import { useState, type FormEvent } from 'react';
import {
  Award,
  Edit3,
  ExternalLink,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router';
import {
  achievementBadgeVariantSchema,
  achievementSlugSchema,
  isoDateSchema,
  periodKeySchema,
  safeHttpUrlSchema,
  warOpponentSchema,
  warResultSchema,
  warScoreSchema,
  warTypeSchema,
  type Achievement,
  type AchievementBadgeVariant,
  type AchievementRule,
  type War,
  type WarParticipant,
  type WarResult,
} from '@shared/contracts.ts';
import { Badge, type BadgeVariant } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { Chip } from '@/components/ui/Chip.tsx';
import { Dialog } from '@/components/ui/Dialog.tsx';
import { EmptyState } from '@/components/ui/EmptyState.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { NumberField } from '@/components/ui/NumberField.tsx';
import { Select } from '@/components/ui/Select.tsx';
import { Tabs, type TabItem } from '@/components/ui/Tabs.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useDataLayer } from '@/data/data-layer-context.ts';
import { useSession } from '@/features/auth/session-store.ts';
import {
  getAvailablePeriods,
  useAdminActionMutation,
  usePanelData,
} from '@/features/shared/usePanelData.ts';
import { SVG_COLORS } from '@/features/stats-lab/charts/chart-types.ts';
import { evaluateNewAwards } from '@/lib/achievements/index.ts';

type WarsTab = 'wars' | 'achievements';

const RESULT_BADGE: Readonly<Record<WarResult, BadgeVariant>> = {
  win: 'gold',
  loss: 'crimson',
  draw: 'neutral',
};

function AchievementEmblem({ variant }: { variant: AchievementBadgeVariant }) {
  const palette = {
    gold: { fill: SVG_COLORS.gold, stroke: SVG_COLORS.ink, accent: SVG_COLORS.crimson },
    crimson: { fill: SVG_COLORS.crimsonDeep, stroke: SVG_COLORS.crimson, accent: SVG_COLORS.gold },
    bone: { fill: SVG_COLORS.bone, stroke: SVG_COLORS.ink, accent: SVG_COLORS.crimson },
    ink: { fill: SVG_COLORS.slate, stroke: SVG_COLORS.ash, accent: SVG_COLORS.crimsonText },
  }[variant];

  return (
    <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0" aria-hidden="true">
      <polygon
        points="24,3 43,12 39,34 24,45 9,34 5,12"
        fill={palette.fill}
        stroke={palette.stroke}
        strokeWidth={2.5}
      />
      <polygon
        points="24,11 32,24 24,36 16,24"
        fill={palette.accent}
        stroke={SVG_COLORS.ink}
        strokeWidth={1.5}
      />
    </svg>
  );
}

function describeRule(rule: AchievementRule): string {
  switch (rule.kind) {
    case 'wars_joined':
      return `Join ${rule.threshold}+ clan war(s)`;
    case 'wars_won':
      return `Win ${rule.threshold}+ clan war(s)`;
    case 'result_field':
      return `${rule.fieldName} ${rule.operator === 'lte' ? '<=' : '>='} ${rule.threshold}`;
    case 'grade_min':
      return `Period score >= ${rule.minScore}%`;
  }
}

export function WarsPage() {
  const session = useSession();
  const dataLayer = useDataLayer();
  const isAdmin = session?.claims.tier === 'admin' && !session.claims.mustChangePassword;
  const panelQuery = usePanelData();
  const actionMutation = useAdminActionMutation();
  const pushToast = useToastStore((state) => state.push);

  const [tab, setTab] = useState<WarsTab>('wars');
  const [warDialogOpen, setWarDialogOpen] = useState(false);
  const [editingWar, setEditingWar] = useState<War | null>(null);
  const [achDialogOpen, setAchDialogOpen] = useState(false);
  const [editingAch, setEditingAch] = useState<Achievement | null>(null);

  const data = panelQuery.data;

  if (panelQuery.isLoading) {
    return (
      <div className="clip-corners border-2 border-ink bg-charcoal p-8 text-sm text-ash">
        Loading war logs and achievements...
      </div>
    );
  }

  if (!data) {
    return <EmptyState title="Wars Unavailable" description="Unable to load war data." />;
  }

  const canSeeWars = isAdmin || data.settings.visitorVisibility.wars;
  const canSeeAchievements = isAdmin || data.settings.visitorVisibility.achievements;

  if (!canSeeWars && !canSeeAchievements) {
    return (
      <EmptyState
        title="Wars & Achievements Are Private"
        description="The clan admin has restricted public visibility of war records and achievements."
        action={
          <Link
            to="/login"
            className="clip-corners clip-corners-sm inline-flex min-h-[44px] items-center border-2 border-ink bg-crimson-deep px-4 py-2 text-xs font-bold tracking-[0.14em] text-bone uppercase hover:bg-crimson"
          >
            Admin Sign In
          </Link>
        }
      />
    );
  }

  const memberNameById = new Map(data.members.map((m) => [m.id, m.displayName]));
  const wins = data.wars.filter((w) => w.result === 'win').length;
  const losses = data.wars.filter((w) => w.result === 'loss').length;
  const draws = data.wars.filter((w) => w.result === 'draw').length;
  const winRate = data.wars.length > 0 ? Math.round((wins / data.wars.length) * 100) : 0;

  const tabs: TabItem<WarsTab>[] = [
    ...(canSeeWars
      ? [{ id: 'wars' as const, label: 'War Log', icon: <Swords className="h-4 w-4" /> }]
      : []),
    ...(canSeeAchievements
      ? [
          {
            id: 'achievements' as const,
            label: 'Achievements',
            icon: <Award className="h-4 w-4" />,
          },
        ]
      : []),
  ];

  const activeTab: WarsTab =
    tab === 'wars' && canSeeWars ? 'wars' : canSeeAchievements ? 'achievements' : 'wars';

  const defaultPeriod = getAvailablePeriods(data.results, '2026-W48')[0] ?? '2026-W48';

  async function runAutoAwardCheck() {
    if (!session) return;
    const latestRes = await dataLayer.data.readPanelData(session.token);
    if (!latestRes.ok) return;
    const snap = latestRes.value;
    const pending = evaluateNewAwards({
      members: snap.members,
      wars: snap.wars,
      resultFields: snap.resultFields,
      results: snap.results,
      gradeBands: snap.gradeBands,
      achievements: snap.achievements,
      existingAwards: snap.memberAchievements,
    });
    if (pending.length === 0) return;

    await actionMutation.mutateAsync({
      action: 'achievements.awardBatch',
      payload: {
        awards: pending.map((item) => ({
          memberId: item.memberId,
          achievementId: item.achievementId,
        })),
      },
    });
    pushToast(`Auto-awarded ${pending.length} achievement(s)`, 'success');
  }

  return (
    <div className="space-y-6">
      <section className="crimson-offset">
        <div className="clip-corners border-2 border-ink bg-charcoal p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="crimson">Combat Chronicle</Badge>
                <Badge variant="gold">
                  <span className="tabular">{winRate}% Win Rate</span>
                </Badge>
              </div>
              <h1 className="text-4xl text-bone sm:text-5xl">WARS &amp; ACHIEVEMENTS</h1>
            </div>

            {isAdmin ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  leadingIcon={<Plus className="h-4 w-4" />}
                  onClick={() => {
                    setEditingWar(null);
                    setWarDialogOpen(true);
                  }}
                >
                  Log War
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  leadingIcon={<Sparkles className="h-4 w-4" />}
                  onClick={() => void runAutoAwardCheck()}
                >
                  Evaluate Awards
                </Button>
              </div>
            ) : null}
          </div>

          {canSeeWars ? (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="border-2 border-ink bg-ink/80 px-4 py-2.5">
                <p className="m-0 text-[11px] font-semibold text-ash uppercase">Total Wars</p>
                <p className="tabular m-0 font-display text-3xl text-bone">{data.wars.length}</p>
              </div>
              <div className="border-2 border-ink bg-ink/80 px-4 py-2.5">
                <p className="m-0 text-[11px] font-semibold text-ash uppercase">Wins</p>
                <p className="tabular m-0 font-display text-3xl text-gold">{wins}</p>
              </div>
              <div className="border-2 border-ink bg-ink/80 px-4 py-2.5">
                <p className="m-0 text-[11px] font-semibold text-ash uppercase">Losses</p>
                <p className="tabular m-0 font-display text-3xl text-crimson-text">{losses}</p>
              </div>
              <div className="border-2 border-ink bg-ink/80 px-4 py-2.5">
                <p className="m-0 text-[11px] font-semibold text-ash uppercase">Draws</p>
                <p className="tabular m-0 font-display text-3xl text-bone">{draws}</p>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <Tabs label="Combat sections" items={tabs} value={activeTab} onChange={setTab} />

      {activeTab === 'wars' && canSeeWars ? (
        data.wars.length === 0 ? (
          <EmptyState
            title="No Wars Logged"
            description="Log your first clan war to populate records and trigger achievements."
          />
        ) : (
          <div className="space-y-4">
            {data.wars.map((war) => (
              <article key={war.id} className="clip-corners border-2 border-ink bg-charcoal p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={RESULT_BADGE[war.result]}>{war.result}</Badge>
                      <Badge variant="outline">{war.warType}</Badge>
                      <span className="tabular text-xs text-ash">{war.warDate}</span>
                    </div>
                    <h2 className="mt-1.5 text-3xl text-bone">VS {war.opponent}</h2>
                  </div>

                  <div className="flex items-center gap-2">
                    {war.score ? (
                      <span className="clip-corners clip-corners-sm tabular border-2 border-ink bg-ink px-3.5 py-1.5 font-display text-2xl text-gold">
                        {war.score}
                      </span>
                    ) : null}
                    {isAdmin ? (
                      <>
                        <IconButton
                          label={`Edit war vs ${war.opponent}`}
                          onClick={() => {
                            setEditingWar(war);
                            setWarDialogOpen(true);
                          }}
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </IconButton>
                        <IconButton
                          label={`Delete war vs ${war.opponent}`}
                          variant="crimson"
                          onClick={async () => {
                            await actionMutation.mutateAsync({
                              action: 'wars.delete',
                              payload: { id: war.id },
                            });
                            pushToast(`Deleted war vs ${war.opponent}`, 'info');
                          }}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </IconButton>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  <p className="m-0 text-xs font-semibold tracking-wider text-ash uppercase">
                    Participants ({war.participants.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {war.participants.map((p) => (
                      <Link
                        key={p.memberId}
                        to={`/panel/members/${p.memberId}`}
                        className="clip-corners clip-corners-sm border border-ash/35 bg-slate px-3 py-1.5 text-xs text-bone hover:border-gold"
                      >
                        <strong className="text-gold">
                          {memberNameById.get(p.memberId) ?? 'Member'}
                        </strong>
                        {p.note ? <span className="text-ash"> — {p.note}</span> : null}
                      </Link>
                    ))}
                  </div>
                </div>

                {war.screenshotUrls.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-ink pt-3">
                    {war.screenshotUrls.map((url, idx) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 border border-crimson bg-ink px-3 py-1 text-xs font-semibold text-crimson-text uppercase hover:text-gold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Evidence Link {idx + 1}</span>
                      </a>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )
      ) : null}

      {activeTab === 'achievements' && canSeeAchievements ? (
        <div className="space-y-4">
          {isAdmin ? (
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="secondary"
                leadingIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setEditingAch(null);
                  setAchDialogOpen(true);
                }}
              >
                Create Achievement Rule
              </Button>
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            {data.achievements.map((ach) => {
              const awards = data.memberAchievements.filter((ma) => ma.achievementId === ach.id);
              const activeAwards = awards.filter((a) => a.revokedAt === null);

              return (
                <article
                  key={ach.id}
                  className="clip-corners flex flex-col justify-between gap-3 border-2 border-ink bg-charcoal p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <AchievementEmblem variant={ach.badgeVariant} />
                      <div>
                        <h2 className="text-2xl text-bone">{ach.name}</h2>
                        <p className="m-0 text-xs text-ash">{ach.description}</p>
                        <p className="tabular mt-1 mb-0 text-[11px] font-semibold text-gold uppercase">
                          Rule: {describeRule(ach.rule)}
                        </p>
                      </div>
                    </div>

                    {isAdmin ? (
                      <div className="flex gap-1">
                        <IconButton
                          label={`Edit ${ach.name}`}
                          onClick={() => {
                            setEditingAch(ach);
                            setAchDialogOpen(true);
                          }}
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </IconButton>
                        <IconButton
                          label={`Delete ${ach.name}`}
                          variant="crimson"
                          onClick={async () => {
                            await actionMutation.mutateAsync({
                              action: 'achievements.delete',
                              payload: { id: ach.id },
                            });
                            pushToast(`Deleted ${ach.name}`, 'info');
                          }}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </IconButton>
                      </div>
                    ) : null}
                  </div>

                  <div className="border-t border-ink pt-3">
                    <p className="m-0 mb-2 text-xs font-semibold text-ash uppercase">
                      Unlocked ({activeAwards.length})
                    </p>
                    {awards.length === 0 ? (
                      <p className="m-0 text-xs text-ash/70">No members unlocked yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {awards.map((award) => {
                          const revoked = award.revokedAt !== null;
                          const name = memberNameById.get(award.memberId) ?? 'Member';
                          return (
                            <div
                              key={award.id}
                              className="inline-flex items-center gap-1.5 border border-ink bg-slate px-2.5 py-1 text-xs"
                            >
                              <span
                                className={
                                  revoked ? 'text-ash/60 line-through' : 'font-semibold text-bone'
                                }
                              >
                                {name}
                              </span>
                              {isAdmin ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await actionMutation.mutateAsync({
                                      action: 'achievements.setRevoked',
                                      payload: {
                                        memberId: award.memberId,
                                        achievementId: ach.id,
                                        revoked: !revoked,
                                      },
                                    });
                                    pushToast(revoked ? 'Restored award' : 'Revoked award', 'info');
                                  }}
                                  className="cursor-pointer text-[11px] font-bold text-crimson-text uppercase hover:text-gold"
                                >
                                  {revoked ? (
                                    <span className="inline-flex items-center gap-0.5">
                                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                      Restore
                                    </span>
                                  ) : (
                                    'Revoke'
                                  )}
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : null}

      <Dialog
        open={warDialogOpen}
        onClose={() => setWarDialogOpen(false)}
        title={editingWar ? `Edit War vs ${editingWar.opponent}` : 'Log Clan War'}
      >
        <WarFormBody
          key={editingWar?.id ?? 'new-war'}
          editingWar={editingWar}
          members={data.members}
          defaultPeriod={defaultPeriod}
          submitting={actionMutation.isPending}
          onClose={() => setWarDialogOpen(false)}
          onSave={async (payload) => {
            await actionMutation.mutateAsync({
              action: 'wars.upsert',
              payload,
            });
            setWarDialogOpen(false);
            pushToast(`Saved war vs ${payload.opponent}`, 'success');
            await runAutoAwardCheck();
          }}
        />
      </Dialog>

      <Dialog
        open={achDialogOpen}
        onClose={() => setAchDialogOpen(false)}
        title={editingAch ? `Edit ${editingAch.name}` : 'Create Achievement'}
      >
        <AchievementFormBody
          key={editingAch?.id ?? 'new-ach'}
          editingAch={editingAch}
          submitting={actionMutation.isPending}
          onClose={() => setAchDialogOpen(false)}
          onSave={async (payload) => {
            await actionMutation.mutateAsync({
              action: 'achievements.upsert',
              payload,
            });
            setAchDialogOpen(false);
            pushToast(`Saved achievement ${payload.name}`, 'success');
          }}
        />
      </Dialog>
    </div>
  );
}

interface WarFormBodyProps {
  editingWar: War | null;
  members: ReadonlyArray<{ id: string; displayName: string }>;
  defaultPeriod: string;
  submitting: boolean;
  onClose: () => void;
  onSave: (payload: {
    id?: string | undefined;
    opponent: string;
    warDate: string;
    warType: string;
    result: WarResult;
    score: string;
    screenshotUrls: string[];
    participants: WarParticipant[];
    syncResultPeriodKey: string | null;
  }) => Promise<void>;
}

function WarFormBody({
  editingWar,
  members,
  defaultPeriod,
  submitting,
  onClose,
  onSave,
}: WarFormBodyProps) {
  const [opponent, setOpponent] = useState(editingWar?.opponent ?? '');
  const [warDate, setWarDate] = useState(
    editingWar?.warDate ?? new Date().toISOString().slice(0, 10),
  );
  const [warType, setWarType] = useState(editingWar?.warType ?? 'Clan War');
  const [result, setResult] = useState<WarResult>(editingWar?.result ?? 'win');
  const [score, setScore] = useState(editingWar?.score ?? '');
  const [urlsText, setUrlsText] = useState((editingWar?.screenshotUrls ?? []).join('\n'));
  const [notesByMember, setNotesByMember] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of editingWar?.participants ?? []) map[p.memberId] = p.note;
    return map;
  });
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(
    () => editingWar?.participants.map((p) => p.memberId) ?? [],
  );
  const [syncPeriod, setSyncPeriod] = useState(defaultPeriod);
  const [error, setError] = useState<string | undefined>(undefined);

  function toggleParticipant(id: string) {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);

    const parsedOpp = warOpponentSchema.safeParse(opponent);
    if (!parsedOpp.success) {
      setError(parsedOpp.error.issues[0]?.message ?? 'Invalid opponent');
      return;
    }
    const parsedDate = isoDateSchema.safeParse(warDate);
    if (!parsedDate.success) {
      setError(parsedDate.error.issues[0]?.message ?? 'Invalid war date');
      return;
    }
    const parsedType = warTypeSchema.safeParse(warType);
    if (!parsedType.success) {
      setError(parsedType.error.issues[0]?.message ?? 'Invalid war type');
      return;
    }
    const parsedScore = warScoreSchema.safeParse(score);
    if (!parsedScore.success) {
      setError(parsedScore.error.issues[0]?.message ?? 'Invalid score');
      return;
    }

    const urls: string[] = [];
    for (const raw of urlsText
      .split(/\s+/)
      .map((u) => u.trim())
      .filter(Boolean)) {
      const checked = safeHttpUrlSchema.safeParse(raw);
      if (!checked.success) {
        setError(checked.error.issues[0]?.message ?? 'Invalid evidence URL');
        return;
      }
      urls.push(checked.data);
    }

    const syncVal = syncPeriod.trim();
    if (syncVal) {
      const parsedPeriod = periodKeySchema.safeParse(syncVal);
      if (!parsedPeriod.success) {
        setError(parsedPeriod.error.issues[0]?.message ?? 'Invalid period key');
        return;
      }
    }

    await onSave({
      ...(editingWar ? { id: editingWar.id } : {}),
      opponent: parsedOpp.data,
      warDate: parsedDate.data,
      warType: parsedType.data,
      result,
      score: parsedScore.data,
      screenshotUrls: urls,
      participants: selectedMemberIds.map((memberId) => ({
        memberId,
        note: notesByMember[memberId] ?? '',
      })),
      syncResultPeriodKey: syncVal || null,
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="max-h-[72dvh] space-y-3 overflow-y-auto pr-1"
    >
      {error ? (
        <div
          role="alert"
          className="border-2 border-crimson bg-ink px-3 py-2 text-xs text-crimson-text"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Opponent Clan"
          name="warOpponent"
          value={opponent}
          onChange={(e) => setOpponent(e.target.value)}
          required
        />
        <Field
          label="War Date"
          name="warDate"
          type="date"
          value={warDate}
          onChange={(e) => setWarDate(e.target.value)}
          required
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field
          label="War Type"
          name="warType"
          value={warType}
          onChange={(e) => setWarType(e.target.value)}
          required
        />
        <Select
          label="Outcome"
          value={result}
          onChange={(v) => {
            const p = warResultSchema.safeParse(v);
            if (p.success) setResult(p.data);
          }}
          options={[
            { value: 'win', label: 'Win' },
            { value: 'loss', label: 'Loss' },
            { value: 'draw', label: 'Draw' },
          ]}
        />
        <Field
          label="Score"
          name="warScore"
          value={score}
          onChange={(e) => setScore(e.target.value)}
          placeholder="5 - 2"
        />
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Participants &amp; Per-Member Notes
        </span>
        <div className="max-h-44 space-y-2 overflow-y-auto border border-ink bg-ink/50 p-2.5">
          {members.map((member) => {
            const checked = selectedMemberIds.includes(member.id);
            return (
              <div key={member.id} className="flex flex-wrap items-center gap-2">
                <Chip active={checked} onClick={() => toggleParticipant(member.id)}>
                  {member.displayName}
                </Chip>
                {checked ? (
                  <input
                    type="text"
                    placeholder="Performance note..."
                    value={notesByMember[member.id] ?? ''}
                    onChange={(e) =>
                      setNotesByMember((prev) => ({ ...prev, [member.id]: e.target.value }))
                    }
                    className="clip-corners clip-corners-sm min-h-[38px] flex-1 border border-ash/30 bg-slate px-2.5 text-xs text-bone focus:border-gold focus:outline-none"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Sync War Counts to Period"
          name="syncPeriodKey"
          value={syncPeriod}
          onChange={(e) => setSyncPeriod(e.target.value)}
          hint="Auto-updates Wars joined / Wars won result fields."
        />
        <Field
          label="Evidence URLs (space separated)"
          name="warUrls"
          value={urlsText}
          onChange={(e) => setUrlsText(e.target.value)}
          placeholder="https://..."
        />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : 'Save War'}
        </Button>
      </div>
    </form>
  );
}

interface AchievementFormBodyProps {
  editingAch: Achievement | null;
  submitting: boolean;
  onClose: () => void;
  onSave: (payload: {
    id?: string | undefined;
    slug: string;
    name: string;
    description: string;
    rule: AchievementRule;
    badgeVariant: AchievementBadgeVariant;
  }) => Promise<void>;
}

function AchievementFormBody({
  editingAch,
  submitting,
  onClose,
  onSave,
}: AchievementFormBodyProps) {
  const [name, setName] = useState(editingAch?.name ?? '');
  const [slug, setSlug] = useState(editingAch?.slug ?? '');
  const [description, setDescription] = useState(editingAch?.description ?? '');
  const [variant, setVariant] = useState<AchievementBadgeVariant>(
    editingAch?.badgeVariant ?? 'crimson',
  );
  const [ruleKind, setRuleKind] = useState<AchievementRule['kind']>(
    editingAch?.rule.kind ?? 'wars_won',
  );
  const [threshold, setThreshold] = useState(
    editingAch?.rule.kind === 'wars_joined' ||
      editingAch?.rule.kind === 'wars_won' ||
      editingAch?.rule.kind === 'result_field'
      ? editingAch.rule.threshold
      : editingAch?.rule.kind === 'grade_min'
        ? editingAch.rule.minScore
        : 3,
  );
  const [fieldName, setFieldName] = useState(
    editingAch?.rule.kind === 'result_field' ? editingAch.rule.fieldName : 'Attendance',
  );
  const [operator, setOperator] = useState<'gte' | 'lte'>(
    editingAch?.rule.kind === 'result_field' ? editingAch.rule.operator : 'gte',
  );
  const [error, setError] = useState<string | undefined>(undefined);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    const derivedSlug =
      slug.trim() ||
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    const parsedSlug = achievementSlugSchema.safeParse(derivedSlug);
    if (!parsedSlug.success) {
      setError(parsedSlug.error.issues[0]?.message ?? 'Invalid achievement slug');
      return;
    }

    let rule: AchievementRule;
    if (ruleKind === 'wars_joined') {
      rule = { kind: 'wars_joined', threshold: Math.max(1, Math.round(threshold)) };
    } else if (ruleKind === 'wars_won') {
      rule = { kind: 'wars_won', threshold: Math.max(1, Math.round(threshold)) };
    } else if (ruleKind === 'grade_min') {
      rule = { kind: 'grade_min', minScore: Math.max(0, Math.min(100, threshold)) };
    } else {
      rule = { kind: 'result_field', fieldName: fieldName.trim(), operator, threshold };
    }

    await onSave({
      ...(editingAch ? { id: editingAch.id } : {}),
      slug: parsedSlug.data,
      name: name.trim(),
      description: description.trim(),
      rule,
      badgeVariant: variant,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      {error ? (
        <div
          role="alert"
          className="border-2 border-crimson bg-ink px-3 py-2 text-xs text-crimson-text"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Name"
          name="achName"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Field
          label="Slug"
          name="achSlug"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="auto-generated"
        />
      </div>

      <Field
        label="Description"
        name="achDesc"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Rule Type"
          value={ruleKind}
          onChange={(v) => setRuleKind(v as AchievementRule['kind'])}
          options={[
            { value: 'wars_won', label: 'Wars Won >=' },
            { value: 'wars_joined', label: 'Wars Joined >=' },
            { value: 'result_field', label: 'Result Field Condition' },
            { value: 'grade_min', label: 'Minimum Period Grade %' },
          ]}
        />
        <Select
          label="Badge Color"
          value={variant}
          onChange={(v) => {
            const p = achievementBadgeVariantSchema.safeParse(v);
            if (p.success) setVariant(p.data);
          }}
          options={achievementBadgeVariantSchema.options.map((v) => ({ value: v, label: v }))}
        />
      </div>

      {ruleKind === 'result_field' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Result Field Name"
            name="achFieldName"
            value={fieldName}
            onChange={(e) => setFieldName(e.target.value)}
          />
          <Select
            label="Condition"
            value={operator}
            onChange={(v) => setOperator(v === 'lte' ? 'lte' : 'gte')}
            options={[
              { value: 'gte', label: 'Greater or equal (>=' },
              { value: 'lte', label: 'Less or equal (<=' },
            ]}
          />
        </div>
      ) : null}

      <NumberField
        label="Threshold / Target"
        value={threshold}
        min={0}
        max={10000}
        onChange={setThreshold}
      />

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : 'Save Achievement'}
        </Button>
      </div>
    </form>
  );
}
