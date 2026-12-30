"use client";

import { NIGERIAN_STATES, areaSuggestionsFor } from "@/lib/geography";

/**
 * State picker plus area entry, used anywhere a place is named.
 *
 * The area box is a free-text input with suggestions attached, not a dropdown.
 * No closed list of Nigerian neighbourhoods is both complete and honest, and
 * forcing someone whose town we failed to list to pick "Other" would throw
 * away the very comparability the benchmark runs on. Suggestions narrow to
 * the chosen state, which also keeps spellings consistent enough to match.
 */
export default function StateAreaFields({
  state,
  area,
  onStateChange,
  onAreaChange,
  areaRequired = true,
  areaLabel = "Area or neighbourhood",
  includeAnyState = false,
}: {
  state: string;
  area: string;
  onStateChange: (value: string) => void;
  onAreaChange: (value: string) => void;
  areaRequired?: boolean;
  areaLabel?: string;
  includeAnyState?: boolean;
}) {
  const suggestions = areaSuggestionsFor(state);
  const listId = `areas-${state.replace(/[^a-zA-Z]/g, "")}`;

  return (
    <>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">State</span>
        <select
          value={state}
          onChange={(e) => {
            onStateChange(e.target.value);
            // The old area almost certainly does not exist in the new state,
            // and a stale value would silently benchmark against nothing.
            onAreaChange("");
          }}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          {includeAnyState && <option value="">Anywhere in Nigeria</option>}
          {NIGERIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">{areaLabel}</span>
        <input
          value={area}
          onChange={(e) => onAreaChange(e.target.value)}
          list={suggestions.length ? listId : undefined}
          required={areaRequired}
          maxLength={100}
          placeholder={suggestions.length ? `e.g. ${suggestions[0]}` : "Type the area or town"}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          autoComplete="off"
        />
        {suggestions.length > 0 && (
          <datalist id={listId}>
            {suggestions.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        )}
        <span className="mt-1 block text-xs text-gray-500">
          Start typing for suggestions, or enter any area — the list is not exhaustive.
        </span>
      </label>
    </>
  );
}
