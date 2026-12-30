import { FormEvent, useEffect, useState } from 'react';
import { ArrowRight, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import { ofKind, type Category, type CategoryRule, type PlanData, type PlanKind, type Tag, type TagRule } from '@suzanne/shared';
import { api } from '../lib/api';
import { money } from '../lib/format';
import { DataTable } from '../components/DataTable';
import { IconButton } from '../components/IconButton';
import { Modal } from '../components/Modal';
import { RowMenu } from '../components/ui/RowMenu';
import { PlanDialog } from '../components/planning/ui';
import { usePlan } from '../components/planning/usePlan';
import type { Run } from '../lib/run';
import '../styles/pages/settings.css';
import '../styles/pages/planning.css';
import { useTranslation } from 'react-i18next';
import { confirmDialog } from '../components/Dialogs';

type Conditional = PlanKind<'rule'>;
/** Plafond enregistré quand « montant maximum » est laissé vide. */
const NO_LIMIT = 1e10;

/** Une seule liste : ce que Suzanne fait d'un libellé reconnu (classer, taguer). */
export function Rules({ userId, rules, categories, categoryById, tags = [], dataVersion = 0, run }: {
  userId: number;
  rules: CategoryRule[];
  categories: Category[];
  categoryById: Map<number, Category>;
  tags?: Tag[];
  dataVersion?: number;
  run: Run;
}) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CategoryRule | null>(null);
  const [editingLimited, setEditingLimited] = useState<Conditional | null>(null);
  const [tagRules, setTagRules] = useState<TagRule[]>([]);
  const { ctx, error } = usePlan(userId, run, dataVersion);
  const tagById = new Map(tags.map((tag) => [tag.id, tag]));
  const conditional = ctx ? ofKind(ctx.p, 'rule').sort((a, b) => b.priority - a.priority) : [];
  const total = rules.length + tagRules.length + conditional.length;

  useEffect(() => {
    let live = true;
    api.tagRules(userId).then((rows) => { if (live) setTagRules(rows); }).catch(() => { /* liste facultative */ });
    return () => { live = false; };
  }, [userId, dataVersion]);

  const update = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const data = new FormData(event.currentTarget);
    const body = { pattern: String(data.get('pattern')).trim(), category_id: Number(data.get('category_id')) };
    if (!body.pattern || !(body.category_id > 0)) return;
    void run(() => api.updateRule(userId, editing.id, body), t('operations.rules.saved')).then((ok) => { if (ok) setEditing(null); });
  };
  // Une règle supprimée se recrée à l'identique : suppression annulable, sans confirmation.
  const remove = (rule: CategoryRule) => void run(() => api.deleteRule(userId, rule.id), t('operations.rules.deleted'), {
    undo: () => api.setRule(userId, { pattern: rule.pattern, category_id: rule.category_id }),
  });
  const removeTag = (rule: TagRule) => void run(() => api.deleteTagRule(userId, rule.id), t('operations.rules.deleted'), {
    undo: () => api.createTagRule(userId, { pattern: rule.pattern, tag_id: rule.tag_id }),
  });
  const applyAll = async () => {
    if (!(await confirmDialog(t('operations.rules.apply_all_confirm')))) return;
    void run(
      async () => ({
        categorized: rules.length ? (await api.applyRules(userId)).categorized : 0,
        tagged: tagRules.length ? (await api.applyTagRules(userId)).tagged : 0,
      }),
      (result) => {
        const { categorized, tagged } = result as { categorized: number; tagged: number };
        return categorized + tagged > 0 ? t('operations.rules.applied', { categorized, tagged }) : t('operations.rules.applied_none');
      },
    );
  };

  const menu = (onSelect: () => void) => <RowMenu items={[{ label: t('operations.rules.delete'), icon: <Trash2 />, danger: true, onSelect }]} />;
  const keyword = (text: string) => (
    <td className="cell-primary"><code className="st-pattern" title={text}>{text}</code><ArrowRight size={14} className="st-arrow" aria-hidden="true" /></td>
  );
  const chip = (tag?: { name: string; color?: string }) => (tag ? <span className="tag-chip" style={{ background: tag.color }}>{tag.name}</span> : null);
  const file = (category?: { name: string; color?: string | null }) => (
    <span className="st-name">
      <span className="dot" style={{ background: category?.color ?? 'var(--faint)' }} aria-hidden="true" />
      {category?.name ?? t('operations.rules.category_gone')}
    </span>
  );

  return (
    <section className="st-page">
      <div className="st-toolbar">
        <p className="st-summary">
          <strong>{total}</strong> {t('operations.rules.count', { count: total })}
          <span className="st-sub">{t('operations.rules.explain')}</span>
        </p>
        <div className="st-toolbar-actions">
          {rules.length + tagRules.length > 0 && (
            <button type="button" className="secondary" onClick={applyAll}><Wand2 size={16} /> {t('operations.rules.apply_existing')}</button>
          )}
          <button type="button" className="primary accent" onClick={() => setCreating(true)} disabled={categories.length === 0}>
            <Plus size={16} /> {t('operations.rules.new_rule')}
          </button>
        </div>
      </div>
      {error && <p className="pg-alert" role="alert">{t('operations.rules.conditional_unavailable')}</p>}

      <div className="panel st-list">
        <DataTable empty={total === 0 ? t('operations.rules.empty') : null}>
          <thead><tr>
            <th>{t('operations.rules.keyword')}</th><th>{t('operations.rules.result')}</th><th>{t('operations.rules.conditions')}</th>
            <th className="actions-cell"><span className="sr-only">{t('operations.rules.actions')}</span></th>
          </tr></thead>
          <tbody>
            {ctx && conditional.map((r) => (
              <tr key={[r.key, r.account, r.side, r.min, r.max].join()}>
                {keyword(r.key)}
                <td data-label={t('operations.rules.result')}>
                  {file(categories.find((c) => c.id === ctx.p.categories.find((x) => x.uid === r.category)?.id))}{' '}
                  {chip(tags.find((tag) => tag.name === ctx.p.tags?.find((x) => x.uid === r.tag)?.name))}
                </td>
                <td className="st-muted" data-label={t('operations.rules.conditions')}><Conditions rule={r} p={ctx.p} /></td>
                <td className="actions-cell">
                  <IconButton label={t('operations.rules.edit')} tone="neutral" icon={<Pencil size={16} />} onClick={() => setEditingLimited(r)} />
                  {menu(() => void ctx.save(r, true))}
                </td>
              </tr>
            ))}
            {rules.map((r) => (
              <tr key={`c${r.id}`}>
                {keyword(r.pattern)}
                <td data-label={t('operations.rules.result')}>{file(categoryById.get(r.category_id))}</td>
                <td className="st-muted" data-label={t('operations.rules.conditions')}>{t('operations.rules.always')}</td>
                <td className="actions-cell">
                  <IconButton label={t('operations.rules.edit')} tone="neutral" icon={<Pencil size={16} />} onClick={() => setEditing(r)} />
                  {menu(() => remove(r))}
                </td>
              </tr>
            ))}
            {tagRules.map((r) => (
              <tr key={`t${r.id}`}>
                {keyword(r.pattern)}
                <td data-label={t('operations.rules.result')}>{chip(tagById.get(r.tag_id)) ?? '—'}</td>
                <td className="st-muted" data-label={t('operations.rules.conditions')}>{t('operations.rules.always')}</td>
                <td className="actions-cell">{menu(() => removeTag(r))}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>

      {(creating || editingLimited) && (
        <RuleDialog
          userId={userId} categories={categories} tags={tags} plan={ctx} run={run} initial={editingLimited}
          onClose={() => { setCreating(false); setEditingLimited(null); }}
        />
      )}
      {editing && (
        <Modal title={t('operations.rules.edit_rule')} onClose={() => setEditing(null)}>
          <form className="form st-form" onSubmit={update}>
            <label className="full">{t('operations.rules.if_label_contains')}
              <input name="pattern" defaultValue={editing.pattern} required maxLength={120} autoComplete="off" autoCapitalize="characters" />
            </label>
            <label className="full">{t('operations.rules.then_file_under')}
              <select name="category_id" defaultValue={editing.category_id} required>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <div className="modal-actions full">
              <button type="button" className="secondary" onClick={() => setEditing(null)}>{t('operations.rules.cancel')}</button>
              <button className="primary">{t('operations.rules.save')}</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

function Conditions({ rule: r, p }: { rule: Conditional; p: PlanData }) {
  const { t } = useTranslation();
  const account = p.accounts.find((a) => a.uid === r.account);
  const fmt = (n: number) => money(n, account?.currency);
  const range = r.max >= NO_LIMIT
    ? (r.min > 0 ? t('operations.rules.from', { min: fmt(r.min) }) : '')
    : r.min > 0 ? t('operations.rules.between', { min: fmt(r.min), max: fmt(r.max) }) : t('operations.rules.up_to', { max: fmt(r.max) });
  return (
    <>
      {[account?.name, r.side === 'income' ? t('operations.rules.incomes') : t('operations.rules.expenses'), range, t('operations.rules.priority_n', { n: r.priority })]
        .filter(Boolean).join(' · ')}
    </>
  );
}

/** Nouvelle règle, ou modification d'une règle limitée (`initial`). */
function RuleDialog({ userId, categories, tags, plan, run, initial, onClose }: {
  userId: number;
  categories: Category[];
  tags: Tag[];
  plan: ReturnType<typeof usePlan>['ctx'];
  run: Run;
  initial: Conditional | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [limited, setLimited] = useState(initial != null);
  const [side, setSide] = useState<'expense' | 'income'>(initial?.side ?? 'expense');
  const p = plan?.p;
  const amount = (n: number) => String(n).replace('.', ',');
  const categoryId = p?.categories.find((c) => c.uid === initial?.category)?.id;
  const tagName = p?.tags?.find((x) => x.uid === initial?.tag)?.name;
  return (
    <PlanDialog
      title={t(initial ? 'operations.rules.edit_rule' : 'operations.rules.new_rule')}
      intro={limited ? t('operations.rules.limited_note') : t('operations.rules.simple_note')}
      submit={t('operations.rules.save')}
      onClose={onClose}
      onSubmit={({ str, num }) => {
        const pattern = str('pattern');
        const category = categories.find((c) => c.id === Number(str('category_id')));
        const tag = tags.find((x) => x.id === Number(str('tag_id')));
        if (limited && plan) {
          const categoryUid = plan.p.categories.find((c) => c.id === category?.id)?.uid;
          if (!categoryUid) return t('operations.rules.need_category');
          const min = num('min', 0);
          const max = num('max', NO_LIMIT);
          if (max < min) return t('operations.rules.bad_range');
          return plan.save({
            kind: 'rule', key: pattern.toUpperCase(), side, account: str('account'), min, max, priority: num('priority', 1),
            category: categoryUid, tag: plan.p.tags?.find((x) => x.name === tag?.name)?.uid ?? null,
          }, false, initial ?? undefined);
        }
        if (!category && !tag) return t('operations.rules.need_result');
        let undo = async () => {};
        return run(
          async () => {
            const rule = category ? await api.setRule(userId, { pattern, category_id: category.id }) : null;
            undo = async () => { if (rule) await api.deleteRule(userId, rule.id); };
            const tagged = tag ? await api.createTagRule(userId, { pattern, tag_id: tag.id }) : null;
            undo = async () => {
              if (rule) await api.deleteRule(userId, rule.id);
              if (tagged) await api.deleteTagRule(userId, tagged.id);
            };
          },
          t('operations.rules.saved'),
          { undo: () => undo() },
        );
      }}
    >
      <label className="full">{t('operations.rules.if_label_contains')}
        <input name="pattern" defaultValue={initial?.key} placeholder="CARREFOUR" /* i18n-ignore */ required maxLength={120} autoComplete="off" autoCapitalize="characters" />
      </label>
      <label className="full" key={limited ? side : 'all'}>{t('operations.rules.then_file_under')}
        <select name="category_id" defaultValue={initial?.side === side ? categoryId : ''} required={limited}>
          <option value="">{limited ? t('operations.rules.choose_category') : t('operations.rules.no_category')}</option>
          {categories.filter((c) => !limited || c.type === side).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {tags.length > 0 && (
        <label className="full">{t('operations.rules.and_tag')}
          <select name="tag_id" defaultValue={tags.find((x) => x.name === tagName)?.id ?? ''}>
            <option value="">{t('operations.rules.no_tag')}</option>
            {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
        </label>
      )}
      {p && !initial && p.accounts.length > 0 && (
        <label className="check full"><input type="checkbox" checked={limited} onChange={(e) => setLimited(e.target.checked)} /> {t('operations.rules.limit')}</label>
      )}
      {limited && p && (
        <>
          <label>{t('operations.rules.account')}
            <select name="account" defaultValue={initial?.account} required>{p.accounts.map((a) => <option key={a.uid} value={a.uid}>{a.name}</option>)}</select>
          </label>
          <label>{t('operations.rules.side')}
            <select value={side} onChange={(e) => setSide(e.target.value as typeof side)}>
              <option value="expense">{t('operations.rules.expenses')}</option>
              <option value="income">{t('operations.rules.incomes')}</option>
            </select>
          </label>
          <label>{t('operations.rules.min')}<input name="min" defaultValue={initial?.min ? amount(initial.min) : ''} inputMode="decimal" autoComplete="off" placeholder={t('operations.rules.no_min')} /></label>
          <label>{t('operations.rules.max')}<input name="max" defaultValue={initial && initial.max < NO_LIMIT ? amount(initial.max) : ''} inputMode="decimal" autoComplete="off" placeholder={t('operations.rules.no_max')} /></label>
          <label className="full">{t('operations.rules.priority')}
            <input name="priority" type="number" inputMode="numeric" min={0} max={99} defaultValue={initial?.priority ?? 1} />
            <small>{t('operations.rules.priority_note')}</small>
          </label>
        </>
      )}
    </PlanDialog>
  );
}
