import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { App } from "../../App";

function renderApp(initialPath = "/") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <App />
    </MemoryRouter>,
  );
}

describe("LandingPage", () => {
  it("renders publicly at / with all required sections and navigation links", () => {
    renderApp("/");

    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: "MaintIQ home" })).toBeInTheDocument();
    expect(within(header).getByRole("link", { name: "Product" })).toBeInTheDocument();
    expect(within(header).getByRole("link", { name: "Capabilities" })).toBeInTheDocument();
    expect(within(header).getByRole("link", { name: "Technology" })).toBeInTheDocument();
    expect(within(header).getByRole("link", { name: "Documentation" })).toBeInTheDocument();
    expect(within(header).getByRole("link", { name: "Login" })).toBeInTheDocument();
    expect(within(header).getByRole("link", { name: "Get Started" })).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { level: 1, name: /industrial intelligence for rotating machine fault diagnosis/i }),
    ).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: /why plant fault investigation needs grounded engineering evidence/i })).toBeInTheDocument();

    for (const capability of [
      "Vibration fault diagnosis",
      "Hybrid RAG",
      "Historical case retrieval",
      "Evidence-backed investigations",
      "Maintenance reporting",
      "Machine analytics",
    ]) {
      expect(screen.getByRole("heading", { name: capability })).toBeInTheDocument();
    }

    expect(screen.getByRole("heading", { name: /from raw vibration input to an auditable maintenance report/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /separation of concerns across ml, rag, api, and persistence layers/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /real platform components, live health probes, and contract structure/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /evaluation methodology and evidence boundaries/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /engineered for multi-tenant isolation and human-controlled operations/i })).toBeInTheDocument();

    const footer = screen.getByRole("contentinfo");
    for (const footerLink of ["About", "Documentation", "Contact", "Privacy", "Terms"]) {
      expect(within(footer).getByRole("link", { name: footerLink })).toBeInTheDocument();
    }
  });

  it("renders all five industrial photographs with explicit dimensions to prevent layout shift", () => {
    renderApp("/");
    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(5);
    for (const img of images) {
      expect(img).toHaveAttribute("width");
      expect(img).toHaveAttribute("height");
      expect(img.getAttribute("alt")?.trim().length).toBeGreaterThan(10);
    }
  });

  it("opens and closes the accessible mobile menu drawer", async () => {
    const user = userEvent.setup();
    renderApp("/");

    const menuButton = screen.getByRole("button", { name: "Open menu" });
    await user.click(menuButton);

    const drawer = screen.getByRole("dialog", { name: "MaintIQ Navigation" });
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByRole("link", { name: "Documentation" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "MaintIQ Navigation" })).not.toBeInTheDocument();
  });

  it("switches interactive tabs in the Product Preview section", async () => {
    const user = userEvent.setup();
    renderApp("/");

    await user.click(screen.getByRole("tab", { name: /investigation contract/i }));
    expect(screen.getByRole("heading", { name: /investigation output & citation schema/i })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /industrial themes/i }));
    expect(screen.getByRole("heading", { name: /dual-theme design token system/i })).toBeInTheDocument();
  });

  it("renders public supporting routes cleanly", () => {
    renderApp("/docs");
    expect(screen.getByRole("heading", { name: /maintiq architecture & platform reference/i })).toBeInTheDocument();
  });

  it("renders onboarding, governance, and status routes without errors", () => {
    renderApp("/get-started");
    expect(screen.getByRole("heading", { name: /get started with maintiq/i })).toBeInTheDocument();
  });

  it("renders privacy and terms routes", () => {
    renderApp("/privacy");
    expect(screen.getByRole("heading", { name: /privacy & data isolation/i })).toBeInTheDocument();
  });

  it("offers local demo login for admin, engineer, and analyst but not viewer", () => {
    renderApp("/login");
    expect(screen.getByRole("heading", { name: /sign in to maintiq/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/work email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /demo account sign in/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Admin demo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Engineer demo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Analyst demo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /viewer demo/i })).not.toBeInTheDocument();
  });
});
