import { makeHass, makeStateObj } from "./__fixtures__/hass";
import { assert } from "superstruct";

import "../src/power-flow-card-plus";
import "../src/ui-editor/custom-positions-editor";
import { cardConfigStruct as editorConfigStruct } from "../src/ui-editor/schema/_schema-all";

const KEY = "power-flow-card-plus-positions:sensor.grid|sensor.solar";
const BASE = { type: "custom:power-flow-card-plus" };

const mouse = (type: string, x: number, y: number) =>
  new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y });

describe("follow-ups of #284", () => {
  let card: any;

  const mount = async (config: Record<string, any>, states: Record<string, string> = {}) => {
    card = document.createElement("power-flow-card-plus");
    card.setConfig({ ...BASE, ...config });
    const all = { "sensor.grid": "500", "sensor.solar": "800", "sensor.battery": "0", ...states };
    card.hass = makeHass({
      states: Object.fromEntries(Object.entries(all).map(([id, s]) => [id, { ...makeStateObj(s), entity_id: id }])),
    } as any);
    document.body.appendChild(card);
    await card.updateComplete;
    return card;
  };
  const entities = (extra: Record<string, any> = {}) => ({
    grid: { entity: "sensor.grid", ...extra.grid },
    solar: { entity: "sensor.solar", ...extra.solar },
    ...(extra.battery ? { battery: { entity: "sensor.battery", ...extra.battery } } : {}),
  });
  const text = (selector: string) => card.shadowRoot.querySelector(selector)?.textContent?.trim();

  beforeEach(() => localStorage.clear());
  afterEach(() => card?.remove());

  describe("stored positions", () => {
    it("a drag stores only the circle that was dragged", async () => {
      localStorage.setItem(KEY, JSON.stringify({ home: { top: 1, left: 2 } }));
      await mount({ enable_drag: true, entities: entities(), custom_positions: { grid: { top: 50, left: 60 } } });
      const solar = card.shadowRoot.querySelector(".circle-container.solar");
      solar.dispatchEvent(mouse("mousedown", 10, 10));
      document.dispatchEvent(mouse("mousemove", 90, 90));
      document.dispatchEvent(mouse("mouseup", 90, 90));
      expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!)).sort()).toEqual(["home", "solar"]);
    });

    it("the editor reset clears the positions stored in this browser", () => {
      localStorage.setItem(KEY, JSON.stringify({ solar: { top: 1, left: 2 } }));
      localStorage.setItem("power-flow-card-plus-positions:other", "{}");
      const editor: any = document.createElement("custom-positions-editor");
      editor.config = { ...BASE, entities: entities(), custom_positions: { solar: { top: 3, left: 4 } } };
      const emitted: any[] = [];
      editor.addEventListener("config-changed", (ev: any) => emitted.push(ev.detail.config));
      editor._resetAll();
      expect(localStorage.getItem(KEY)).toBeNull();
      expect(localStorage.getItem("power-flow-card-plus-positions:other")).toBe("{}");
      expect(emitted[0]).not.toHaveProperty("custom_positions");
    });
  });

  describe("visual editor", () => {
    it.each([
      ["self_sufficiency position", { custom_positions: { self_sufficiency: { top: 1, left: 2 } } }],
      ["show_self_sufficiency", { show_self_sufficiency: true }],
      ["grid_options", { grid_options: { columns: 12, rows: 6 } }],
      ["layout_options", { layout_options: { grid_columns: 4 } }],
      ["visibility", { visibility: [{ condition: "screen", media_query: "(min-width: 0px)" }] }],
    ])("accepts %s", (_name, extra) => {
      expect(() => assert({ ...BASE, entities: entities(), ...extra }, editorConfigStruct)).not.toThrow();
    });
  });

  describe("zero values", () => {
    it("are hidden by default", async () => {
      await mount({ entities: entities({ battery: {} }) }, { "sensor.grid": "0", "sensor.solar": "0" });
      expect(text(".circle-container.solar .solar")).toBeUndefined();
      expect(text(".circle-container.grid .consumption")).toBeUndefined();
      expect(text(".circle-container.grid .return")).toBeUndefined();
      expect(text(".circle-container.battery .battery-in")).toBeUndefined();
    });

    it("solar shows 0 with display_zero_state: true", async () => {
      await mount({ entities: entities({ solar: { display_zero_state: true } }) }, { "sensor.solar": "0" });
      expect(text(".circle-container.solar .solar")).toMatch(/^0\s*W$/);
    });

    it("grid and battery show both directions with display_state: two_way", async () => {
      await mount(
        { entities: entities({ grid: { display_state: "two_way" }, battery: { display_state: "two_way" } }) },
        { "sensor.grid": "0", "sensor.solar": "0" }
      );
      expect(text(".circle-container.grid .consumption")).toMatch(/0\s*W$/);
      expect(text(".circle-container.grid .return")).toMatch(/0\s*W$/);
      expect(text(".circle-container.battery .battery-in")).toMatch(/0\s*W$/);
      expect(text(".circle-container.battery .battery-out")).toMatch(/0\s*W$/);
    });
  });
});
