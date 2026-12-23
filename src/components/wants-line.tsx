import { Plus } from "lucide-react";
import { CATEGORIES, CATEGORY_INFO, type Category } from "@/lib/categories";
import { MAX_WANTS } from "@/lib/planner/request";
import { CategoryMark } from "./category-mark";

/** Builds the order of the day as a metro line: add stations, tap one to take it off. */
export function WantsLine({
  wants,
  onChange,
}: {
  wants: Category[];
  onChange: (wants: Category[]) => void;
}) {
  const isFull = wants.length >= MAX_WANTS;
  return (
    <fieldset className="rounded-xl bg-board p-4 text-on-board">
      <legend className="sr-only">What you want, in order</legend>
      <ol className="grid grid-cols-6">
        {wants.map((want, i) => {
          const name = CATEGORY_INFO[want].want;
          return (
            <li key={i} className="relative text-center">
              {i < wants.length - 1 && (
                <span
                  aria-hidden
                  className="absolute top-[18px] left-1/2 h-2 w-full -translate-y-1/2 bg-signal"
                />
              )}
              <button
                type="button"
                onClick={() => onChange(wants.filter((_, j) => j !== i))}
                aria-label={`Stop ${i + 1}: ${name}. Remove`}
                title="Remove"
                className="group relative w-full rounded-lg pb-1 focus-visible:outline-offset-4"
              >
                <span className="inline-flex rounded-full ring-3 ring-board group-hover:opacity-70">
                  <CategoryMark category={want} kind="place" />
                </span>
                <span className="mt-1.5 block px-0.5 text-xs leading-tight text-board-soft group-hover:line-through">
                  {name}
                </span>
              </button>
            </li>
          );
        })}
        {wants.length === 0 && (
          <li className="col-span-6 py-3 text-sm text-board-soft">Add your first stop.</li>
        )}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-board-rule pt-4">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            disabled={isFull}
            onClick={() => onChange([...wants, category])}
            className="btn btn-board min-h-10 gap-1.5 px-3 text-sm"
          >
            <Plus aria-hidden size={15} />
            {CATEGORY_INFO[category].want}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
