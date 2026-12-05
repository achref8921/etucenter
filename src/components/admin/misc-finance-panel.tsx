"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Trash2,
  Loader2,
  X,
  Receipt,
  TrendingDown,
  TrendingUp,
  Save,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { appNow, dateKey } from "@/lib/timezone";

const EXPENSE_CATEGORIES = [
  "Réparations",
  "Fournitures / matériel",
  "Produits de nettoyage",
  "Loyer",
  "Électricité / eau",
  "Internet / téléphone",
  "Publicité",
  "Salaires",
  "Autre",
];

const REVENUE_CATEGORIES = [
  "Contribution professeur",
  "Prestation externe",
  "Location salle",
  "Autre",
];

interface TeacherOption {
  id: string;
  nom: string;
  prenom: string;
}

interface MiscEntry {
  id: string;
  kind: "expense" | "revenue";
  amount: number;
  description: string;
  category: string | null;
  date: string;
  teacher: { id: string; nom: string; prenom: string } | null;
  createdAt: string;
}

interface MiscResponse {
  month: string;
  expensesTotal: number;
  revenuesTotal: number;
  entries: MiscEntry[];
  teachers: TeacherOption[];
}

interface MiscFinancePanelProps {
  month: string;
  /** Appelé après chaque ajout/suppression pour rafraîchir le bénéfice net. */
  onChanged?: () => void | Promise<void>;
}

function formatEntryDate(key: string): string {
  return formatDate(`${key}T12:00:00.000Z`);
}

export default function MiscFinancePanel({ month, onChanged }: MiscFinancePanelProps) {
  const [data, setData] = useState<MiscResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<"expense" | "revenue">("expense");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(dateKey(appNow()));
  const [teacherId, setTeacherId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/finance-extra?month=${month}`);
      if (!res.ok) throw new Error("Erreur lors du chargement des finances");
      const json = (await res.json()) as MiscResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    }
  }, [month]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    load().finally(() => setLoading(false));
  }, [load]);

  const resetForm = () => {
    setKind("expense");
    setAmount("");
    setDescription("");
    setCategory("");
    setDate(dateKey(appNow()));
    setTeacherId("");
  };

  const openForm = () => {
    resetForm();
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const numeric = Number(amount.replace(",", "."));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError("Le montant doit être supérieur à 0");
      return;
    }
    if (description.trim().length < 2) {
      setError("Description requise (au moins 2 caractères)");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/finance-extra", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          amount: numeric,
          description: description.trim(),
          category: category || null,
          date,
          teacherId: kind === "revenue" && teacherId ? teacherId : null,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Erreur lors de l'enregistrement");
      closeForm();
      await load();
      await onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (entry: MiscEntry) => {
    if (!window.confirm("Supprimer cette ligne ? Cette action est définitive.")) return;
    setDeletingId(entry.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/finance-extra/${entry.id}?kind=${entry.kind}`,
        { method: "DELETE" }
      );
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Erreur lors de la suppression");
      await load();
      await onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setDeletingId(null);
    }
  };

  const categories = kind === "expense" ? EXPENSE_CATEGORIES : REVENUE_CATEGORIES;
  const entries = data?.entries ?? [];
  const teachers = useMemo(() => data?.teachers ?? [], [data]);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-[var(--foreground-faint)]" />
          <h2 className="text-[13px] font-semibold text-[var(--foreground)]">
            Dépenses & revenus directs
          </h2>
        </div>
        <button
          type="button"
          onClick={openForm}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Ajouter
        </button>
      </div>

      {error && (
        <div className="mx-5 mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-[12px] text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 px-5 py-4 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
              Revenus directs
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrency(data?.revenuesTotal ?? 0)}
            </p>
          </div>
          <TrendingUp className="h-5 w-5 text-emerald-500/70" />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
              Dépenses
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-red-600 dark:text-red-400">
              {formatCurrency(data?.expensesTotal ?? 0)}
            </p>
          </div>
          <TrendingDown className="h-5 w-5 text-red-500/70" />
        </div>
      </div>

      <div className="overflow-x-auto border-t border-[var(--border)]">
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
          </div>
        ) : entries.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13px] text-[var(--foreground-faint)]">
            Aucune dépense ni revenu direct enregistré pour ce mois.
          </p>
        ) : (
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border)]">
                <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                  Type
                </th>
                <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                  Description
                </th>
                <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                  Date
                </th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                  Montant
                </th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {entries.map((entry) => (
                <tr
                  key={`${entry.kind}-${entry.id}`}
                  className="hover:bg-neutral-100/50 dark:hover:bg-[#1e2128]"
                >
                  <td className="px-4 py-2.5">
                    {entry.kind === "expense" ? (
                      <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-900/30 dark:text-red-300">
                        Dépense
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                        Revenu
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--foreground)]">
                    <div className="font-medium">{entry.description}</div>
                    <div className="text-[11px] text-[var(--foreground-faint)]">
                      {entry.category || "—"}
                      {entry.teacher
                        ? ` · ${entry.teacher.prenom} ${entry.teacher.nom}`
                        : ""}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--foreground-faint)]">
                    {formatEntryDate(entry.date)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                      entry.kind === "expense"
                        ? "text-red-600 dark:text-red-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {entry.kind === "expense" ? "−" : "+"}
                    {formatCurrency(entry.amount)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(entry)}
                      disabled={deletingId === entry.id}
                      className="inline-flex items-center justify-center rounded-md border border-[var(--border)] p-1.5 text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-900/20"
                      aria-label="Supprimer"
                    >
                      {deletingId === entry.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[var(--foreground)]">
                Nouvelle ligne
              </h3>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1e2128]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setKind("expense");
                  setCategory("");
                  setTeacherId("");
                }}
                className={`rounded-lg border px-3 py-2 text-[13px] font-medium transition-colors ${
                  kind === "expense"
                    ? "border-red-300 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-900/20 dark:text-red-300"
                    : "border-[var(--border)] text-[var(--foreground-subtle)] hover:bg-neutral-50 dark:hover:bg-[#1e2128]"
                }`}
              >
                Dépense
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind("revenue");
                  setCategory("");
                }}
                className={`rounded-lg border px-3 py-2 text-[13px] font-medium transition-colors ${
                  kind === "revenue"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300"
                    : "border-[var(--border)] text-[var(--foreground-subtle)] hover:bg-neutral-50 dark:hover:bg-[#1e2128]"
                }`}
              >
                Revenu direct
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--foreground-subtle)]">
                  Montant (DT)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-neutral-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600/20 dark:text-neutral-100"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--foreground-subtle)]">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    kind === "expense"
                      ? "Ex. réparation climatiseur"
                      : "Ex. contribution mensuelle du prof X"
                  }
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-neutral-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600/20 dark:text-neutral-100"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[var(--foreground-subtle)]">
                    Catégorie
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-neutral-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600/20 dark:text-neutral-100"
                  >
                    <option value="">—</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[var(--foreground-subtle)]">
                    Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-neutral-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600/20 dark:text-neutral-100"
                    required
                  />
                </div>
              </div>

              {kind === "revenue" && (
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[var(--foreground-subtle)]">
                    Professeur (optionnel)
                  </label>
                  <select
                    value={teacherId}
                    onChange={(e) => setTeacherId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-neutral-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600/20 dark:text-neutral-100"
                  >
                    <option value="">— Aucun —</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.prenom} {t.nom}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={submitting}
                  className="flex-1 rounded-lg border border-[var(--border)] px-4 py-2 text-[13px] font-medium text-neutral-600 hover:bg-neutral-50 disabled:opacity-50 dark:text-neutral-300 dark:hover:bg-[#1e2128]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
