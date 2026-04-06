'use client';

import { cn } from '@/lib/utils';

const ageGroups = ['18-24', '25-34', '35-44', '45-54', '55-64'];
const genders = ['Male', 'Female'];

const heatmapData: Record<string, Record<string, number>> = {
  Male: {
    '18-24': 2.1,
    '25-34': 3.8,
    '35-44': 4.2,
    '45-54': 2.9,
    '55-64': 1.5,
  },
  Female: {
    '18-24': 3.2,
    '25-34': 4.6,
    '35-44': 3.9,
    '45-54': 3.1,
    '55-64': 2.0,
  },
};

function getColor(roas: number): string {
  if (roas >= 4.0) return 'bg-green-500 text-white';
  if (roas >= 3.5) return 'bg-green-400 text-white';
  if (roas >= 3.0) return 'bg-green-300 text-green-900';
  if (roas >= 2.5) return 'bg-yellow-300 text-yellow-900';
  if (roas >= 2.0) return 'bg-orange-300 text-orange-900';
  if (roas >= 1.5) return 'bg-orange-400 text-white';
  return 'bg-red-400 text-white';
}

interface AudienceHeatmapProps {
  campaignLabel?: string;
}

export default function AudienceHeatmap({ campaignLabel }: AudienceHeatmapProps) {
  return (
    <div className="card">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-surface-900">
          ROAS by Age x Gender
        </h3>
        {campaignLabel && (
          <span className="text-xs text-surface-800/50">{campaignLabel}</span>
        )}
      </div>

      {/* Color scale legend */}
      <div className="mb-4 flex items-center gap-2 text-xs text-surface-800/60">
        <span>Low ROAS</span>
        <div className="flex h-3 overflow-hidden rounded">
          <div className="w-6 bg-red-400" />
          <div className="w-6 bg-orange-400" />
          <div className="w-6 bg-orange-300" />
          <div className="w-6 bg-yellow-300" />
          <div className="w-6 bg-green-300" />
          <div className="w-6 bg-green-400" />
          <div className="w-6 bg-green-500" />
        </div>
        <span>High ROAS</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className="pb-2 text-left text-xs font-medium text-surface-800/50" />
              {ageGroups.map((age) => (
                <th
                  key={age}
                  className="pb-2 text-center text-xs font-medium text-surface-800/50"
                >
                  {age}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {genders.map((gender) => (
              <tr key={gender}>
                <td className="pr-3 py-1 text-xs font-medium text-surface-800/70">
                  {gender}
                </td>
                {ageGroups.map((age) => {
                  const roas = heatmapData[gender][age];
                  return (
                    <td key={age} className="p-1">
                      <div
                        className={cn(
                          'flex h-12 items-center justify-center rounded-lg text-sm font-bold transition-transform hover:scale-105',
                          getColor(roas)
                        )}
                      >
                        {roas.toFixed(1)}x
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
