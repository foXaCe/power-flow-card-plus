import { html } from "lit";
import { PowerFlowCardPlus } from "../power-flow-card-plus";
import { displayValue, getEntityUnit } from "../utils/displayValue";
import { generalSecondarySpan } from "./spans/generalSecondarySpan";
import { TemplatesObj } from "../type";
import { ConfigEntities, PowerFlowCardPlusConfig } from "../power-flow-card-plus-config";
import { formatNumber, HomeAssistant } from "@/ha";
import { customPositionStyle } from "@/utils/customPositionStyle";

/**
 * Resolve the grid consumption entity id. Used to discover the real unit of
 * measurement (W, kW, …) so we don't hardcode the W → kW conversion.
 */
const resolveGridConsumptionEntityId = (entities: ConfigEntities): string | undefined => {
  const ent = entities.grid?.entity;
  if (!ent) return undefined;
  if (typeof ent === "string") return ent;
  return ent.consumption ?? ent.production;
};

/**
 * Compute the hourly cost from the current grid power and tariff using the
 * real unit of the grid entity (W, kW, MW). Returns a localized formatted
 * string ready for display.
 */
const formatHourlyCost = (hass: HomeAssistant, entities: ConfigEntities, grid: any): string => {
  const tariff = Number(grid?.cost?.tariff ?? 0); // currency / kWh
  const fromGridRaw = Number(grid?.state?.fromGrid ?? 0);
  const decimals: number = grid?.cost?.decimals ?? 2;
  const rawUnitLabel: string = grid?.cost?.unit ?? "/kWh";
  const unitLabel = rawUnitLabel.replace("/kWh", "/h");

  const entityId = resolveGridConsumptionEntityId(entities);
  const entityUnit = (getEntityUnit(hass, entityId) ?? "W").toUpperCase();

  // Convert the grid power value to kW depending on the real unit.
  let powerKW = fromGridRaw;
  if (entityUnit === "W") {
    powerKW = fromGridRaw / 1000;
  } else if (entityUnit === "MW") {
    powerKW = fromGridRaw * 1000;
  } // KW or anything else -> assume already kW

  const hourly = powerKW * tariff;
  const formatted = formatNumber(hourly, hass?.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${formatted} ${unitLabel}`;
};

export const gridElement = (
  main: PowerFlowCardPlus,
  config: PowerFlowCardPlusConfig,
  { entities, grid, templatesObj }: { entities: ConfigEntities; grid: any; templatesObj: TemplatesObj }
) => {
  // Safe check for pulse animation
  const isPulsing = config.circle_pulse_animation && grid?.state && (Math.abs(grid.state.fromGrid || 0) > 0 || Math.abs(grid.state.toGrid || 0) > 0);

  // Apply custom position if configured (override defaults)
  const customStyle = customPositionStyle(config.custom_positions?.grid, true);

  // aria-label enrichi avec la valeur courante (consommation, sinon injection),
  // lu par les lecteurs d'écran au focus uniquement.
  const gridDisplayOpts = {
    unit: grid.unit,
    unitWhiteSpace: grid.unit_white_space,
    decimals: grid.decimals,
    watt_threshold: config.watt_threshold,
  };
  const gridValueStr =
    (grid.state.fromGrid ?? 0) > 0
      ? displayValue(main.hass, config, grid.state.fromGrid, gridDisplayOpts)
      : (grid.state.toGrid ?? 0) > 0
        ? displayValue(main.hass, config, grid.state.toGrid, gridDisplayOpts)
        : "";
  const gridAriaLabel = gridValueStr ? `${grid.name ?? "Grid"}, ${gridValueStr}` : (grid.name ?? "Grid");

  return html`<div
    class="circle-container grid"
    style="${customStyle}"
    @mousedown=${(e: MouseEvent) => (main as any)._onDragStart?.(e, "grid")}
    @touchstart=${(e: TouchEvent) => (main as any)._onDragStart?.(e, "grid")}
  >
    <div
      class="circle ${isPulsing ? "pulse-animation" : ""}"
      role="button"
      tabindex="0"
      aria-label="${gridAriaLabel}"
      @click=${(e: { stopPropagation: () => void; target: HTMLElement }) => {
        const outageTarget = grid.powerOutage?.entityGenerator ?? entities.grid?.power_outage?.entity;
        const target =
          grid.powerOutage?.isOutage && outageTarget
            ? outageTarget
            : typeof entities.grid!.entity === "string"
              ? entities.grid!.entity
              : entities.grid!.entity.consumption!;
        main.openDetails(e, entities.grid?.tap_action, target);
      }}
      @keydown=${(e: { key: string; stopPropagation: () => void; target: HTMLElement }) => {
        if (e.key === "Enter" || e.key === " ") {
          const outageTarget = grid.powerOutage?.entityGenerator ?? entities.grid?.power_outage?.entity;
          const target =
            grid.powerOutage?.isOutage && outageTarget
              ? outageTarget
              : typeof entities.grid!.entity === "string"
                ? entities.grid!.entity
                : entities.grid!.entity.consumption!;
          main.openDetails(e, entities.grid?.tap_action, target);
        }
      }}
    >
      ${generalSecondarySpan(main.hass, main, config, templatesObj, grid, "grid")}
      ${grid.icon !== " " ? html` <ha-icon id="grid-icon" .icon=${grid.icon} />` : null}
      ${
        // Zero is hidden unless two_way is set explicitly (#284).
        ((grid.state.toGrid ?? 0) > 0 || entities.grid?.display_state === "two_way") &&
        (entities.grid?.display_state === "two_way" ||
          entities.grid?.display_state === undefined ||
          (entities.grid?.display_state === "one_way_no_zero" && (grid.state.toGrid ?? 0) > 0) ||
          (entities.grid?.display_state === "one_way" && (grid.state.fromGrid ?? 0) === 0)) &&
        grid.state.toGrid !== null &&
        !grid.powerOutage?.isOutage
          ? html`<span
              class="return"
              @click=${(e: { stopPropagation: () => void; target: HTMLElement }) => {
                const target = typeof entities.grid!.entity === "string" ? entities.grid!.entity : entities.grid!.entity.production!;
                main.openDetails(e, entities.grid?.tap_action, target);
              }}
              @keydown=${(e: { key: string; stopPropagation: () => void; target: HTMLElement }) => {
                if (e.key === "Enter" || e.key === " ") {
                  const target = typeof entities.grid!.entity === "string" ? entities.grid!.entity : entities.grid!.entity.production!;
                  main.openDetails(e, entities.grid?.tap_action, target);
                }
              }}
            >
              <ha-icon class="small" .icon=${"mdi:arrow-left"}></ha-icon>

              ${displayValue(main.hass, config, grid.state.toGrid, {
                unit: grid.unit,
                unitWhiteSpace: grid.unit_white_space,
                decimals: grid.decimals,
                watt_threshold: config.watt_threshold,
              })}
            </span>`
          : null
      }
      ${
        ((grid.state.fromGrid ?? 0) > 0 || entities.grid?.display_state === "two_way") &&
        (((entities.grid?.display_state === "two_way" ||
          entities.grid?.display_state === undefined ||
          (entities.grid?.display_state === "one_way_no_zero" && (grid.state.fromGrid ?? 0) > 0) ||
          (entities.grid?.display_state === "one_way" && (grid.state.toGrid ?? 0) === 0 && (grid.state.fromGrid ?? 0) > 0)) &&
          grid.state.fromGrid !== null &&
          !grid.powerOutage?.isOutage) ||
          (grid.powerOutage?.isOutage && !!grid.powerOutage?.entityGenerator))
          ? html` <span
              class="consumption"
              @click=${(e: { stopPropagation: () => void; target: HTMLElement }) => {
                const target = typeof entities.grid!.entity === "string" ? entities.grid!.entity : entities.grid!.entity.consumption!;
                main.openDetails(e, entities.grid?.tap_action, target);
              }}
              @keydown=${(e: { key: string; stopPropagation: () => void; target: HTMLElement }) => {
                if (e.key === "Enter" || e.key === " ") {
                  const target = typeof entities.grid!.entity === "string" ? entities.grid!.entity : entities.grid!.entity.consumption!;
                  main.openDetails(e, entities.grid?.tap_action, target);
                }
              }}
            >
              <ha-icon class="small" .icon=${"mdi:arrow-right"}></ha-icon>
              ${displayValue(main.hass, config, grid.state.fromGrid, {
                unit: grid.unit,
                unitWhiteSpace: grid.unit_white_space,
                decimals: grid.decimals,
                watt_threshold: config.watt_threshold,
              })}
            </span>`
          : ""
      }
      ${grid.powerOutage?.isOutage && !grid.powerOutage?.entityGenerator ? html`<span class="grid power-outage">${grid.powerOutage.name}</span>` : ""}
    </div>
    <span class="label">${grid.name}</span>
    ${
      grid.cost?.enabled && Number.isFinite(grid.cost.tariff) && grid.cost.tariff > 0 && (grid.state.fromGrid ?? 0) > 0
        ? html`<span class="cost-info"> ${formatHourlyCost(main.hass, entities, grid)} </span>`
        : ""
    }
  </div>`;
};
