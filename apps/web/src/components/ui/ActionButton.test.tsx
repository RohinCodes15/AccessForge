import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { ActionButton, type ActionStatus } from "./ActionButton";

const button = (status: ActionStatus, onClick?: () => void) => (
  <ActionButton
    status={status}
    pendingLabel="Sending"
    successLabel="Sent"
    errorLabel="Not sent"
    onClick={onClick}
  >
    Send
  </ActionButton>
);

test("spins only while the action runs, so a waiting page is at rest", () => {
  const { container, rerender } = render(button("idle"));
  expect(container.querySelector(".animate-spin")).toBeNull();

  rerender(button("pending"));
  expect(container.querySelector(".animate-spin")).not.toBeNull();

  rerender(button("success"));
  expect(container.querySelector(".animate-spin")).toBeNull();
});

test("keeps focus but does not run twice while the action runs", async () => {
  const onClick = vi.fn();
  const { rerender } = render(button("idle", onClick));
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(onClick).toHaveBeenCalledTimes(1);

  rerender(button("pending", onClick));
  const busy = screen.getByRole("button", { name: "Sending" });
  await userEvent.click(busy);

  expect(busy).toHaveFocus();
  expect(busy).toHaveAttribute("aria-busy", "true");
  expect(onClick).toHaveBeenCalledTimes(1);
});
