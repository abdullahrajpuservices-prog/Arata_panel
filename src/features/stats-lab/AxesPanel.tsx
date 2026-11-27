import { useState, type FormEvent } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { STAT_MIN_AXES, type StatItem } from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { Chip } from '@/components/ui/Chip.tsx';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog.tsx';
import { Dialog } from '@/components/ui/Dialog.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { Tooltip } from '@/components/ui/Tooltip.tsx';
import { canAddAxis, canRemoveAxis } from '@/lib/scale/index.ts';
import { validateStatDraft } from '@/lib/validation/stat-validation.ts';

export interface AxesPanelProps {
  libraryStats: readonly StatItem[];
  selectedStatIds: readonly string[];
  maxAxes: number;
  isAdmin: boolean;
  onChangeSelection: (nextIds: string[]) => void;
  onCreateStat?: ((draft: { name: string; description: string }) => Promise<boolean>) | undefined;
  onUpdateStat?:
    ((draft: { id: string; name: string; description: string }) => Promise<boolean>) | undefined;
  onDeleteStat?: ((stat: StatItem) => Promise<void>) | undefined;
}

interface SortableAxisRowProps {
  stat: StatItem;
  index: number;
  total: number;
  canRemove: boolean;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
}

function SortableAxisRow({
  stat,
  index,
  total,
  canRemove,
  onMove,
  onRemove,
}: SortableAxisRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stat.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`clip-corners clip-corners-sm flex items-center justify-between gap-2 border-2 px-2.5 py-1.5 ${
        isDragging ? 'border-gold bg-ink' : 'border-ink bg-slate'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label={`Reorder ${stat.name}`}
          {...attributes}
          {...listeners}
          className="inline-flex min-h-[44px] min-w-[36px] cursor-grab items-center justify-center text-ash hover:text-gold active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="tabular text-xs text-gold">{index + 1}.</span>
        <span className="truncate text-sm font-semibold text-bone uppercase">{stat.name}</span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <IconButton
          label={`Move ${stat.name} up`}
          variant="ghost"
          disabled={index === 0}
          onClick={() => onMove(index, index - 1)}
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label={`Move ${stat.name} down`}
          variant="ghost"
          disabled={index === total - 1}
          onClick={() => onMove(index, index + 1)}
        >
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </IconButton>

        {canRemove ? (
          <IconButton
            label={`Remove ${stat.name} axis`}
            variant="ghost"
            onClick={() => onRemove(stat.id)}
          >
            <Trash2 className="h-4 w-4 text-crimson-text" aria-hidden="true" />
          </IconButton>
        ) : (
          <Tooltip content={`At least ${STAT_MIN_AXES} axes must remain selected`}>
            <IconButton label={`Remove ${stat.name} axis`} variant="ghost" disabled>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

export function AxesPanel({
  libraryStats,
  selectedStatIds,
  maxAxes,
  isAdmin,
  onChangeSelection,
  onCreateStat,
  onUpdateStat,
  onDeleteStat,
}: AxesPanelProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [createError, setCreateError] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);

  const [editingStat, setEditingStat] = useState<StatItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState<string | undefined>(undefined);
  const [deletingStat, setDeletingStat] = useState<StatItem | null>(null);

  const statMap = new Map(libraryStats.map((stat) => [stat.id, stat]));
  const selectedStats = selectedStatIds
    .map((id) => statMap.get(id))
    .filter((stat): stat is StatItem => stat !== undefined);
  const unselectedStats = libraryStats.filter((stat) => !selectedStatIds.includes(stat.id));

  const allowAdd = canAddAxis(selectedStats.length, maxAxes);
  const allowRemove = canRemoveAxis(selectedStats.length);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = selectedStatIds.indexOf(String(active.id));
    const newIndex = selectedStatIds.indexOf(String(over.id));
    if (oldIndex >= 0 && newIndex >= 0) {
      onChangeSelection(arrayMove([...selectedStatIds], oldIndex, newIndex));
    }
  }

  function handleMove(from: number, to: number) {
    if (to < 0 || to >= selectedStatIds.length) return;
    onChangeSelection(arrayMove([...selectedStatIds], from, to));
  }

  function handleRemove(id: string) {
    if (!allowRemove) return;
    onChangeSelection(selectedStatIds.filter((item) => item !== id));
  }

  function handleAdd(id: string) {
    if (!allowAdd || selectedStatIds.includes(id)) return;
    onChangeSelection([...selectedStatIds, id]);
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    if (!onCreateStat) return;
    const checked = validateStatDraft(newName, newDescription, libraryStats);
    if (!checked.ok) {
      setCreateError(checked.message);
      return;
    }
    setCreateError(undefined);
    setCreating(true);
    try {
      const ok = await onCreateStat({ name: checked.name, description: checked.description });
      if (ok) {
        setNewName('');
        setNewDescription('');
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleEditSubmit(event: FormEvent) {
    event.preventDefault();
    if (!editingStat || !onUpdateStat) return;
    const checked = validateStatDraft(editName, editDesc, libraryStats, editingStat.id);
    if (!checked.ok) {
      setEditError(checked.message);
      return;
    }
    setEditError(undefined);
    const ok = await onUpdateStat({
      id: editingStat.id,
      name: checked.name,
      description: checked.description,
    });
    if (ok) setEditingStat(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Active Chart Axes
        </span>
        <Badge variant={allowAdd ? 'gold' : 'crimson'}>
          <span className="tabular" data-testid="axis-counter">
            {selectedStats.length} / {maxAxes}
          </span>
        </Badge>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext
          items={selectedStats.map((stat) => stat.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2">
            {selectedStats.map((stat, index) => (
              <SortableAxisRow
                key={stat.id}
                stat={stat}
                index={index}
                total={selectedStats.length}
                canRemove={allowRemove}
                onMove={handleMove}
                onRemove={handleRemove}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <div className="space-y-2 border-t-2 border-ink pt-4">
        <span className="block text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Stat Library ({libraryStats.length})
        </span>

        {unselectedStats.length === 0 ? (
          <p className="m-0 text-xs text-ash/80">All library stats are currently on the chart.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {unselectedStats.map((stat) =>
              allowAdd ? (
                <Chip key={stat.id} onClick={() => handleAdd(stat.id)}>
                  <Plus className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                  <span>{stat.name}</span>
                </Chip>
              ) : (
                <Tooltip key={stat.id} content={`Maximum of ${maxAxes} axes reached`}>
                  <Chip disabled>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{stat.name}</span>
                  </Chip>
                </Tooltip>
              ),
            )}
          </div>
        )}

        {isAdmin ? (
          <div className="mt-3 space-y-2">
            <span className="block text-[11px] font-semibold tracking-wider text-ash/85 uppercase">
              Manage Library Stats
            </span>
            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {libraryStats.map((stat) => (
                <div
                  key={stat.id}
                  className="flex items-center justify-between gap-2 border border-ink bg-ink/40 px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-semibold text-bone">{stat.name}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    <IconButton
                      label={`Rename ${stat.name}`}
                      variant="ghost"
                      onClick={() => {
                        setEditingStat(stat);
                        setEditName(stat.name);
                        setEditDesc(stat.description);
                        setEditError(undefined);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </IconButton>
                    <IconButton
                      label={`Delete ${stat.name} from library`}
                      variant="ghost"
                      disabled={libraryStats.length <= STAT_MIN_AXES}
                      onClick={() => setDeletingStat(stat)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-crimson-text" aria-hidden="true" />
                    </IconButton>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {isAdmin && onCreateStat ? (
        <form
          onSubmit={handleCreateSubmit}
          noValidate
          className="space-y-3 border-t-2 border-ink pt-4"
        >
          <span className="block text-xs font-semibold tracking-[0.14em] text-gold uppercase">
            Create Stat in Library
          </span>
          <Field
            label="Stat Name"
            name="newStatName"
            placeholder="e.g. Parry Timing"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            error={createError}
            maxLength={20}
            required
          />
          <Field
            label="Short Description"
            name="newStatDesc"
            placeholder="Optional note"
            value={newDescription}
            onChange={(event) => setNewDescription(event.target.value)}
            maxLength={200}
          />
          <Button type="submit" size="sm" fullWidth disabled={creating}>
            {creating ? 'Creating...' : 'Add to Library'}
          </Button>
        </form>
      ) : null}

      <Dialog open={editingStat !== null} onClose={() => setEditingStat(null)} title="Rename Stat">
        <form onSubmit={handleEditSubmit} noValidate className="space-y-4">
          <Field
            label="Stat Name"
            name="editStatName"
            value={editName}
            onChange={(event) => setEditName(event.target.value)}
            error={editError}
            maxLength={20}
            required
          />
          <Field
            label="Short Description"
            name="editStatDesc"
            value={editDesc}
            onChange={(event) => setEditDesc(event.target.value)}
            maxLength={200}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingStat(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Stat</Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deletingStat !== null}
        title="Delete Stat"
        description={
          deletingStat
            ? `Delete "${deletingStat.name}" from the clan stat library? You will have 10 seconds to undo.`
            : ''
        }
        confirmLabel="Delete Stat"
        onCancel={() => setDeletingStat(null)}
        onConfirm={async () => {
          if (!deletingStat || !onDeleteStat) return;
          const target = deletingStat;
          setDeletingStat(null);
          await onDeleteStat(target);
        }}
      />
    </div>
  );
}
