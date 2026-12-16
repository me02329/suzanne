import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ofKind } from '@suzanne/shared';
import { Modal } from '../Modal';
import { fields, type Context } from './Planning';

export function Rules({ p, save }: Context) {
  const { t } = useTranslation();
  const [open, show] = useState(false);
  const [side, change] = useState<'income' | 'expense'>('expense');
  const rules = ofKind(p, 'rule').sort((a, b) => b.priority - a.priority);
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>{t('pilotage.advanced')}</h2>
        <button className="secondary" onClick={() => show(true)}>
          {t('pilotage.new_rule')}
        </button>
      </div>
      {rules.map((r) => (
        <div key={r.key} className="pilot-line">
          <span>
            {r.key} · {p.accounts.find((a) => a.uid === r.account)?.name}
            <small>
              {r.min} – {r.max} · {p.categories.find((c) => c.uid === r.category)?.name} ·{' '}
              {p.tags?.find((tag) => tag.uid === r.tag)?.name} ({r.priority})
            </small>
          </span>
          <button className="secondary" onClick={() => save(r, true)}>
            {t('pilotage.remove')}
          </button>
        </div>
      ))}
      {open && (
        <Modal title={t('pilotage.advanced')} onClose={() => show(false)}>
          <p>{t('pilotage.order')}</p>
          <form
            className="pilot-grid"
            onSubmit={async (e) => {
              const { str, num } = fields(e);
              if (
                await save({
                  kind: 'rule',
                  key: str('pattern').toUpperCase(),
                  side,
                  account: str('account'),
                  tag: str('tag') || null,
                  min: num('min'),
                  max: num('max'),
                  priority: num('priority'),
                  category: str('category'),
                })
              )
                show(false);
            }}
          >
            <label>
              {t('pilotage.keyword')}
              <input name="pattern" required maxLength={120} />
            </label>
            <label>
              {t('pilotage.account')}
              <select required name="account">
                {p.accounts.map((a) => (
                  <option key={a.id} value={a.uid}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('pilotage.side')}
              <select value={side} onChange={(e) => change(e.target.value as typeof side)}>
                <option value="expense">{t('pilotage.expense')}</option>
                <option value="income">{t('pilotage.income')}</option>
              </select>
            </label>
            <label>
              {t('pilotage.min')}
              <input required name="min" inputMode="decimal" defaultValue="0" />
            </label>
            <label>
              {t('pilotage.max')}
              <input required name="max" inputMode="decimal" defaultValue="100000" />
            </label>
            <label>
              {t('pilotage.cat')}
              <select required name="category" key={side}>
                {p.categories
                  .filter((c) => c.type === side)
                  .map((c) => (
                    <option key={c.id} value={c.uid}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t('pilotage.tag')}
              <select name="tag">
                <option value="">—</option>
                {p.tags?.map((a) => (
                  <option key={a.uid} value={a.uid}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('pilotage.priority')}
              <input required name="priority" type="number" min="0" max="99" defaultValue="1" />
            </label>
            <button className="primary accent">{t('pilotage.save')}</button>
          </form>
        </Modal>
      )}
    </article>
  );
}
