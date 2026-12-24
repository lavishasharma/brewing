import { Plus } from "lucide-react";
import { CATEGORIES, CATEGORY_INFO, type Category } from "@/lib/categories";
import { MAX_WANTS } from "@/lib/planner/request";
import { CategoryMark } from "./category-mark";

/** Builds the order of the day along the gilt line: add stops, tap one to take it off. */
export function WantsLine({
  wants,
  onChange,
}: {
  wants: Category[];
  onChange: (wants: Category[]) => void;
}) {
  const isFull = wants.length >= MAX_WANTS;
  return (
    <fieldset className="cloth rounded-xl border-[1.5px] border-lead p-4 dark:border-rule">
      <legend className="sr-only">What you want, in order</legend>
      <ol
        className="grid"
        style={{ gridTemplateColumns: `repeat(${Math.max(5, wants.length)}, minmax(0, 1fr))` }}
      >
        {wants.map((want, i) => {
          const name = CATEGORY_INFO[want].want;
          return (
            <li key={i} className="relative text-center">
              {i < wants.length - 1 && (
                <span
                  aria-hidden
                  className="absolute top-[18px] left-1/2 h-2 w-full -translate-y-1/2 border-y-[1.5px] border-lead bg-gilt"
                />
              )}
              <button
                type="button"
                onClick={() => onChange(wants.filter((_, j) => j !== i))}
                aria-label={`Stop ${i + 1}: ${name}. Remove`}
                title="Remove"
                className="group relative w-full rounded-lg pb-1 focus-visible:outline-offset-4"
              >
                <span className="inline-flex rounded-full ring-3 ring-card transition-transform group-hover:scale-90">
                  <CategoryMark category={want} kind="place" />
                </span>
                <span className="mt-1.5 block px-px text-[0.6875rem] leading-tight font-medium [font-stretch:80%] sm:text-xs sm:[font-stretch:100%] group-hover:line-through">
                  {name}
                </span>
              </button>
            </li>
          );
        })}
        {wants.length === 0 && (
          <li className="col-span-full py-3 text-sm">Add your first stop.</li>
        )}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            disabled={isFull}
            onClick={() => onChange([...wants, category])}
            className="btn btn-line btn-sm"
          >
            <Plus aria-hidden size={15} />
            {CATEGORY_INFO[category].want}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
