import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, Input, Modal } from "..";

describe("Button", () => {
  it("is disabled and busy while loading", () => {
    render(<Button loading>Save</Button>);
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
  });
});

describe("Input", () => {
  it("associates label and error message with the control", () => {
    render(<Input label="Asset tag" error="Required" />);
    const input = screen.getByLabelText("Asset tag");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Required");
  });
});

describe("Modal", () => {
  it("closes on Escape and restores focus to the trigger", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = render(<><button>trigger</button><Modal open={false} onClose={onClose} title="T">body</Modal></>);
    const trigger = screen.getByText("trigger");
    trigger.focus();
    rerender(<><button>trigger</button><Modal open onClose={onClose} title="T">body</Modal></>);
    expect(screen.getByRole("dialog", { name: "T" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<><button>trigger</button><Modal open={false} onClose={onClose} title="T">body</Modal></>);
    expect(trigger).toHaveFocus();
  });

  it("keeps focus inside the dialog when tabbing", async () => {
    const user = userEvent.setup();
    render(<Modal open onClose={() => undefined} title="T" footer={<button>ok</button>}>body</Modal>);
    for (let i = 0; i < 5; i++) await user.tab();
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
  });
});
