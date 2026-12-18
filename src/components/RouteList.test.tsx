// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { RouteList } from "./RouteList.tsx";

it("shows a haul loss in words", () => {
  const threats = new Map([[2, { systemId: 2, level: "danger" as const, labels: ["Haul loss" as const] }]]);
  render(
    <RouteList
      path={[{ id: 2, name: "Uedama", security: 0.5 }]}
      threats={threats}
      selectedId={null}
      onSelect={() => {}}
    />,
  );
  expect(screen.getByText("Haul loss")).toBeTruthy();
  expect(screen.getByText("Uedama")).toBeTruthy();
});
