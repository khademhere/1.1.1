import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  CustomCategory,
  CustomCategoryColor,
  CustomCategoryIcon,
  ExpenseCategory,
} from '../types/trip';
import {
  CUSTOM_CATEGORY_COLORS,
  CUSTOM_CATEGORY_ICONS,
  MAX_CUSTOM_CATEGORIES,
  buildCustomCategoryId,
} from '../utils/customCategories';
import { CATEGORY_LABELS, CATEGORY_ORDER } from '../utils/settlement';
import {
  CUSTOM_CATEGORY_COLOR_CLASSES,
  CustomCategoryGlyph,
} from './CustomCategoryIcon';

interface CustomCategoriesModalProps {
  isOpen: boolean;
  categories: CustomCategory[];
  isLocked?: boolean;
  onClose: () => void;
  onSaveCategory: (category: CustomCategory, existingId?: string) => void;
  onDeleteCategory: (categoryId: string) => void;
}

export function CustomCategoriesModal({
  isOpen,
  categories,
  isLocked = false,
  onClose,
  onSaveCategory,
  onDeleteCategory,
}: CustomCategoriesModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<CustomCategoryIcon>('coffee');
  const [color, setColor] = useState<CustomCategoryColor>('amber');
  const [baseCategory, setBaseCategory] = useState<ExpenseCategory>('meals');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEditingId(null);
    setName('');
    setIcon('coffee');
    setColor('amber');
    setBaseCategory('meals');
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setIcon('coffee');
    setColor('amber');
    setBaseCategory('meals');
    setError(null);
  };

  const handleStartEdit = (cat: CustomCategory) => {
    setEditingId(cat.id);
    setName(cat.name);
    setIcon(cat.icon);
    setColor(cat.color);
    setBaseCategory(cat.baseCategory);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a category name.');
      return;
    }
    const duplicate = categories.some(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.id !== editingId,
    );
    if (duplicate) {
      setError(`A category named "${trimmed}" already exists.`);
      return;
    }
    if (!editingId && categories.length >= MAX_CUSTOM_CATEGORIES) {
      setError(`You can create up to ${MAX_CUSTOM_CATEGORIES} custom categories per trip.`);
      return;
    }

    const existingIds = new Set(categories.map((c) => c.id));
    const id = editingId ?? buildCustomCategoryId(trimmed, existingIds);
    onSaveCategory(
      {
        id,
        name: trimmed.slice(0, 32),
        icon,
        color,
        baseCategory,
      },
      editingId ?? undefined,
    );
    resetForm();
  };

  const previewColor = CUSTOM_CATEGORY_COLOR_CLASSES[color];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-categories-modal-title"
        data-testid="custom-categories-modal"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="custom-categories-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Custom Categories
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Create icon-and-color labels linked to a core budget group (Lodging, Meals, Transit, or Other).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom categories modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Add / Edit form */}
          <form onSubmit={handleSubmit} className="space-y-3.5 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                {editingId ? 'Edit Category' : 'New Custom Category'}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${previewColor.badge}`}
              >
                <CustomCategoryGlyph icon={icon} className="h-3.5 w-3.5" />
                <span>{name.trim() || 'Preview'}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="custom-category-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Category Name
                </label>
                <input
                  id="custom-category-name"
                  data-testid="custom-category-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. Street Food, Souvenirs"
                  maxLength={32}
                  disabled={isLocked}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-category-base"
                  className="block text-xs font-medium text-slate-700"
                >
                  Counts Toward Budget
                </label>
                <select
                  id="custom-category-base"
                  data-testid="custom-category-base-select"
                  value={baseCategory}
                  onChange={(e) => setBaseCategory(e.target.value as ExpenseCategory)}
                  disabled={isLocked}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700">Icon</span>
              <div className="mt-1.5 grid grid-cols-7 gap-1.5">
                {CUSTOM_CATEGORY_ICONS.map((opt) => {
                  const selected = icon === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isLocked}
                      title={opt.label}
                      aria-label={`Icon ${opt.label}`}
                      aria-pressed={selected}
                      data-testid={`custom-cat-icon-${opt.id}`}
                      onClick={() => setIcon(opt.id)}
                      className={`inline-flex h-8 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        selected
                          ? `${previewColor.softBg} ${previewColor.iconText} ring-1 ${previewColor.activeRing}`
                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <CustomCategoryGlyph icon={opt.id} className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700">Color</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {CUSTOM_CATEGORY_COLORS.map((opt) => {
                  const selected = color === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isLocked}
                      title={opt.label}
                      aria-label={`Color ${opt.label}`}
                      aria-pressed={selected}
                      data-testid={`custom-cat-color-${opt.id}`}
                      onClick={() => setColor(opt.id)}
                      className={`h-6 w-6 rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:ring-offset-slate-900 ${
                        selected ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: opt.swatchHex }}
                    />
                  );
                })}
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={isLocked}
                data-testid="save-custom-category-button"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{editingId ? 'Save Changes' : 'Add Category'}</span>
              </button>
            </div>
          </form>

          {/* Existing custom categories list */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>Saved for this trip ({categories.length}/{MAX_CUSTOM_CATEGORIES})</span>
            </div>

            {categories.length === 0 ? (
              <p className="mt-2 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                No custom categories yet. Add labels like Street Food, Coffee, Flights, or Souvenirs above.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white" data-testid="custom-categories-list">
                {categories.map((cat) => {
                  const colorClasses = CUSTOM_CATEGORY_COLOR_CLASSES[cat.color];
                  return (
                    <li
                      key={cat.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${colorClasses.softBg} ${colorClasses.iconText}`}
                        >
                          <CustomCategoryGlyph icon={cat.icon} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {cat.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            Budget group: {CATEGORY_LABELS[cat.baseCategory]}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => handleStartEdit(cat)}
                          aria-label={`Edit category '${cat.name}'`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => {
                            if (editingId === cat.id) resetForm();
                            onDeleteCategory(cat.id);
                          }}
                          aria-label={`Delete category '${cat.name}'`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
