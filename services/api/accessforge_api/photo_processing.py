"""Decode, orient, strip EXIF/GPS metadata, and resize uploaded report photos."""

from dataclasses import dataclass
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_STORED_BYTES = 5 * 1024 * 1024
MAX_SOURCE_PIXELS = 25_000_000
MAX_PHOTO_DIMENSION = 1280
JPEG_QUALITY = 82
OUTPUT_MEDIA_TYPE = "image/jpeg"
ALLOWED_FORMATS = frozenset({"JPEG", "PNG", "WEBP"})
WHITE_RGB = (255, 255, 255)


class InvalidPhotoError(ValueError):
    """Raised when uploaded bytes are empty, malformed, or an unsupported format."""


class PhotoTooLargeError(ValueError):
    """Raised when an upload or its encoded output exceeds configured byte limits."""


@dataclass(frozen=True)
class ProcessedPhoto:
    """Sanitized, EXIF-free, resized JPEG ready for reviewer-only storage."""

    image_bytes: bytes
    media_type: str
    width: int
    height: int


def _to_rgb(image: Image.Image) -> Image.Image:
    if image.mode == "RGB":
        return image
    has_alpha = image.mode in {"RGBA", "LA"} or (
        image.mode == "P" and "transparency" in image.info
    )
    if has_alpha:
        rgba = image.convert("RGBA")
        background = Image.new("RGB", rgba.size, WHITE_RGB)
        background.paste(rgba, mask=rgba.getchannel("A"))
        return background
    return image.convert("RGB")


def sanitize_and_resize_photo(raw_bytes: bytes) -> ProcessedPhoto:
    """Strip all EXIF/GPS/XMP metadata by copying raw pixels and resize to bounds."""
    if not raw_bytes:
        raise InvalidPhotoError("Uploaded photo is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise PhotoTooLargeError("Uploaded photo exceeds maximum size.")

    old_max_pixels = Image.MAX_IMAGE_PIXELS
    Image.MAX_IMAGE_PIXELS = MAX_SOURCE_PIXELS
    try:
        with Image.open(BytesIO(raw_bytes)) as opened:
            if opened.format not in ALLOWED_FORMATS:
                raise InvalidPhotoError("Photo must be JPEG, PNG, or WebP.")
            width, height = opened.size
            if width < 1 or height < 1 or (width * height) > MAX_SOURCE_PIXELS:
                raise InvalidPhotoError("Photo dimensions exceed safe bounds.")
            oriented = ImageOps.exif_transpose(opened)
            rgb = _to_rgb(oriented)
            # Reconstruct from raw RGB pixel bytes so zero metadata survives.
            clean = Image.frombytes("RGB", rgb.size, rgb.tobytes())
    except (InvalidPhotoError, PhotoTooLargeError):
        raise
    except (
        UnidentifiedImageError,
        Image.DecompressionBombError,
        OSError,
        ValueError,
    ) as error:
        raise InvalidPhotoError("Uploaded file is not a valid image.") from error
    finally:
        Image.MAX_IMAGE_PIXELS = old_max_pixels

    clean.thumbnail(
        (MAX_PHOTO_DIMENSION, MAX_PHOTO_DIMENSION),
        Image.Resampling.LANCZOS,
    )
    buffer = BytesIO()
    clean.save(buffer, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    encoded = buffer.getvalue()
    if len(encoded) > MAX_STORED_BYTES:
        raise PhotoTooLargeError("Processed photo exceeds storage limit.")
    return ProcessedPhoto(
        image_bytes=encoded,
        media_type=OUTPUT_MEDIA_TYPE,
        width=clean.width,
        height=clean.height,
    )
