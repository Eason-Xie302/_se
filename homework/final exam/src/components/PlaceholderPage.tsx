import { Clock, Layers } from 'lucide-react';

interface PlaceholderPageProps {
  title: string;
  phaseLabel: string;
  description: string;
  plannedFeatures: string[];
}

export function PlaceholderPage({
  title,
  phaseLabel,
  description,
  plannedFeatures,
}: PlaceholderPageProps) {
  return (
    <div className="mx-auto max-w-3xl py-6">
      <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-8 shadow-xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#8294F5]/40 bg-[#8294F5]/15 px-3 py-1 text-xs font-medium text-[#8294F5]">
          <Clock className="h-3.5 w-3.5" />
          {phaseLabel}
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#EDF3FC]">
          {title}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#9AABC2]">
          {description}
        </p>

        <div className="mt-6 rounded-xl border border-[#2B3D57] bg-[#131F32] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#55B9CC]">
            <Layers className="h-4 w-4" />
            預計納入的功能項目
          </div>
          <ul className="mt-3.5 space-y-2.5 text-sm text-[#EDF3FC]/90">
            {plannedFeatures.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8294F5]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-5 text-xs text-[#9AABC2]/75">
          目前資料庫結構已預留對應欄位，第一階段所建立的遊戲與活動紀錄將在後續階段直接延續使用。
        </p>
      </div>
    </div>
  );
}