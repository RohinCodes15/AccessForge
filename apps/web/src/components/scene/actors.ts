import {
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector2,
  type Camera,
  type Object3D,
} from "three";

// Things on a street that answer the pointer: each stirs when it is pointed at, and plays its
// answer once when it is clicked.

/** Something that can be clicked. `share` runs from 0 to 1 through its answer, then rests at 0. */
type Actor = {
  readonly target: Mesh;
  readonly length: number;
  readonly onPoke?: () => void;
  readonly act: (share: number, hover: number) => void;
  /** One of a kind is enough for the keyboard's turn. */
  readonly isInTurn: boolean;
  share: number;
  hover: number;
};

/** Swings back and forth `turns` times and dies away. */
export const wobble = (share: number, turns: number) =>
  Math.sin(share * Math.PI * 2 * turns) * (1 - share) ** 2;

export function createActors(isStill: boolean) {
  const actors: Actor[] = [];
  const raycaster = new Raycaster();
  let hovered: Actor | null = null;
  let nextTurn = 0;
  const isShown = ({ target }: Actor) => target.parent?.visible === true;

  function at(camera: Camera, x: number, y: number): Actor | null {
    raycaster.setFromCamera(new Vector2(x, y), camera);
    const [hit] = raycaster.intersectObjects(
      actors.filter(isShown).map(({ target }) => target),
      false,
    );
    return actors.find(({ target }) => target === hit?.object) ?? null;
  }
  function start(actor: Actor | null | undefined): boolean {
    if (!actor || isStill || actor.share > 0) return false;
    actor.share = 0.0001;
    actor.onPoke?.();
    return true;
  }

  return {
    /** Makes a thing clickable through an unseen box round it, kinder than its exact shape. */
    add(
      parent: Object3D,
      [w, h, d]: readonly [number, number, number],
      length: number,
      act: Actor["act"],
      extra: { readonly onPoke?: () => void; readonly isInTurn?: boolean } = {},
    ): void {
      const target = new Mesh(
        new BoxGeometry(w, h, d).translate(0, h / 2, 0),
        new MeshBasicMaterial(),
      );
      target.visible = false;
      parent.add(target);
      actors.push({ target, length, act, isInTurn: true, ...extra, share: 0, hover: 0 });
    },
    play(seconds: number): void {
      actors.forEach((actor) => {
        const isHovered = actor === hovered;
        actor.hover += ((isHovered ? 1 : 0) - actor.hover) * (1 - Math.exp(-seconds * 12));
        if (actor.share > 0) {
          actor.share += seconds / actor.length;
          if (actor.share >= 1) actor.share = 0;
        }
        actor.act(actor.share, actor.hover);
      });
    },
    isPlaying: () => actors.some(({ share }) => share > 0),
    /** Points at a place in the picture. Says what is there, and whether that has changed. */
    point(camera: Camera, x: number, y: number) {
      const found = isStill ? null : at(camera, x, y);
      const hasChanged = found !== hovered;
      hovered = found;
      return { isOnSomething: found !== null, hasChanged };
    },
    leave(): void {
      hovered = null;
    },
    /** Each says whether something has started to answer. */
    poke: (camera: Camera, x: number, y: number) => start(at(camera, x, y)),
    pokeNext(): boolean {
      const inTurn = actors.filter((actor) => actor.isInTurn && isShown(actor));
      const isStarted = start(inTurn[nextTurn % inTurn.length]);
      nextTurn += 1;
      return isStarted;
    },
  };
}
