import type { KnifeRecord } from '../../shared/types/knife';

import { KNIFE_FIELDS } from './knifeFields';

export function KnifeDetailsCard({ knife }: { knife: KnifeRecord }) {
  return (
    <dl class="knife-card" aria-label="Карточка ножа">
      {KNIFE_FIELDS.map(([field, label]) => knife[field]?.trim() && (
        <div key={field} class={field === 'name' ? 'knife-name' : 'detail-row'}>
          <dt>{label}</dt><dd>{knife[field]}</dd>
        </div>
      ))}
    </dl>
  );
}
