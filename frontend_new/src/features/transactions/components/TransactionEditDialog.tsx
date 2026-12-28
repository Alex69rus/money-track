import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDaysIcon,
  ChevronRightIcon,
  FolderPenIcon,
  LoaderCircleIcon,
  TagsIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup } from "@/components/ui/field";
import { getCategoryIconPalette } from "@/components/category-color";
import { CategoryIconGlyph } from "@/components/category-icon-glyph";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { TransactionCategorySelectorDialog } from "@/features/transactions/components/TransactionCategorySelectorDialog";
import { TransactionTagSelectorDialog } from "@/features/transactions/components/TransactionTagSelectorDialog";
import { cn } from "@/lib/utils";
import aedSymbol from "@/assets/aed-symbol.png";
import { ApiRequestError } from "@/services/api/client";
import { deleteTransaction, updateTransaction } from "@/services/api/transactions";
import type { Category, Transaction, TransactionRefund, UpdateTransactionPayload } from "@/types/transactions";

interface TransactionEditDialogProps {
  open: boolean;
  transaction: Transaction | null;
  categories: Category[];
  availableTags: string[];
  onOpenChange: (open: boolean) => void;
  onSaved: (transaction: Transaction) => void;
  onDeleted: (transactionId: number) => void;
  presentation?: "dialog" | "page";
  activeSubpage?: "none" | "category" | "tags";
  onOpenCategoryPage?: () => void;
  onOpenTagsPage?: () => void;
}

function toErrorMessage(error: unknown, fallbackMessage: string): string {
  if (error instanceof ApiRequestError) {
    return error.message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallbackMessage;
}

function toDateTimeLocalValue(date: Date): string {
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function isTagsEqual(first: string[], second: string[]): boolean {
  if (first.length !== second.length) {
    return false;
  }

  return first.every((tag, index) => tag === second[index]);
}

function areRefundsEqual(first: TransactionRefund[], second: TransactionRefund[]): boolean {
  if (first.length !== second.length) {
    return false;
  }

  return first.every(
    (refund, index) =>
      refund.id === second[index]?.id &&
      refund.amount === second[index]?.amount &&
      refund.note === second[index]?.note,
  );
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  RUB: "₽",
  INR: "₹",
};

function normalizeCurrency(currency: string): string {
  return currency.trim().toUpperCase();
}

function resolveCurrencySymbol(currency: string): string {
  const normalized = normalizeCurrency(currency);
  if (!normalized) {
    return "$";
  }
  return CURRENCY_SYMBOLS[normalized] ?? normalized;
}

function formatDateTimePreview(dateTimeValue: string): string {
  const parsedDate = new Date(dateTimeValue);
  if (Number.isNaN(parsedDate.getTime())) {
    return "Select date & time";
  }

  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsedDate);
}

function formatEditableAmount(amount: number): string {
  const rendered = amount.toString();
  const decimalIndex = rendered.indexOf(".");

  if (decimalIndex === -1) {
    return `${rendered}.00`;
  }

  return rendered.length - decimalIndex === 2 ? `${rendered}0` : rendered;
}

function normalizeEditableAmount(value: string): string | null {
  const normalized = value.replace(/,/g, ".");
  return /^-?\d*(?:\.\d*)?$/.test(normalized) ? normalized : null;
}

function toMoneyCents(value: string): number | null {
  const normalized = normalizeEditableAmount(value);
  if (!normalized?.trim()) {
    return null;
  }

  const match = /^(-?)(\d+)(?:\.(\d{0,2}))?$/.exec(normalized);
  if (!match) {
    return null;
  }

  const whole = Number(match[2]);
  if (!Number.isSafeInteger(whole) || whole > Math.floor(Number.MAX_SAFE_INTEGER / 100)) {
    return null;
  }

  const cents = whole * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  return match[1] === "-" ? -cents : cents;
}

function formatMoneyCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absoluteCents = Math.abs(cents);
  const whole = Math.floor(absoluteCents / 100);
  const fraction = String(absoluteCents % 100).padStart(2, "0");
  return `${sign}${whole}.${fraction}`;
}

function refundValidationMessage(refundAmount: string, transactionAmount: string): string | null {
  if (!refundAmount.trim()) {
    return null;
  }

  const refundCents = toMoneyCents(refundAmount);
  if (refundCents === null || refundCents <= 0) {
    return "Refund amount must be greater than zero.";
  }

  const transactionCents = toMoneyCents(transactionAmount);
  if (transactionCents === null || transactionCents >= 0) {
    return "Refunds can only be added to expense transactions.";
  }

  if (refundCents > Math.abs(transactionCents)) {
    return "Refunds cannot exceed the transaction amount";
  }

  return null;
}

function withAmountSign(value: string, sign: "income" | "expense"): string {
  const normalized = normalizeEditableAmount(value) ?? "";
  const magnitude = normalized.replace(/^-/, "");

  if (!magnitude) {
    return sign === "expense" ? "-" : "";
  }

  if (Number(magnitude) === 0) {
    return magnitude;
  }

  return sign === "expense" ? `-${magnitude}` : magnitude;
}

export function TransactionEditDialog({
  open,
  transaction,
  categories,
  availableTags,
  onOpenChange,
  onSaved,
  onDeleted,
  presentation = "dialog",
  activeSubpage = "none",
  onOpenCategoryPage,
  onOpenTagsPage,
}: TransactionEditDialogProps): JSX.Element {
  const [amount, setAmount] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [currency, setCurrency] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [refunds, setRefunds] = useState<TransactionRefund[]>([]);
  const [addingRefund, setAddingRefund] = useState(false);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [refundAddError, setRefundAddError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [categorySelectorOpen, setCategorySelectorOpen] = useState(false);
  const [tagSelectorOpen, setTagSelectorOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const initializedTransactionIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open || !transaction) {
      initializedTransactionIdRef.current = null;
      return;
    }

    if (initializedTransactionIdRef.current === transaction.id) {
      return;
    }

    initializedTransactionIdRef.current = transaction.id;
    setAmount(formatEditableAmount(transaction.amount));
    setTransactionDate(toDateTimeLocalValue(transaction.transactionDate));
    setCurrency(transaction.currency);
    setCategoryId(transaction.categoryId);
    setTags(transaction.tags);
    setNote(transaction.note ?? "");
    setRefunds(transaction.refunds);
    setAddingRefund(false);
    setRefundAmount("");
    setRefundNote("");
    setRefundAddError(null);
    setError(null);
    setDeleteConfirmOpen(false);
    setCategorySelectorOpen(false);
    setTagSelectorOpen(false);
  }, [open, transaction]);

  const categoryById = useMemo(() => {
    return new Map(categories.map((category) => [category.id, category]));
  }, [categories]);

  const selectedCategory = categoryId === null ? null : (categoryById.get(categoryId) ?? null);
  const selectedCategoryLabel = selectedCategory?.name ?? (categoryId === null ? "Uncategorized" : "Unknown");
  const categoryPalette = getCategoryIconPalette(selectedCategory?.color, 0.24);
  const normalizedCurrency = normalizeCurrency(currency);
  const currencySymbol = resolveCurrencySymbol(currency);
  const transactionDateLabel = formatDateTimePreview(transactionDate);
  const amountCents = toMoneyCents(amount);
  const hasRefunds = refunds.length > 0;
  const isExpense = amount.trim().startsWith("-") || (hasRefunds && amountCents === 0);
  const refundInputError = addingRefund ? refundValidationMessage(refundAmount, amount) : null;
  const displayedRefundError = refundInputError ?? refundAddError;
  const hasInvalidRefundDraft = addingRefund && displayedRefundError !== null;
  const canAddRefund = isExpense && amountCents !== null && amountCents < 0;

  const hasChanges = useMemo(() => {
    if (!transaction) {
      return false;
    }

    return (
      Number(amount) !== transaction.amount ||
      transactionDate !== toDateTimeLocalValue(transaction.transactionDate) ||
      currency.trim() !== transaction.currency ||
      categoryId !== transaction.categoryId ||
      note !== (transaction.note ?? "") ||
      !isTagsEqual(tags, transaction.tags) ||
      !areRefundsEqual(refunds, transaction.refunds)
    );
  }, [amount, categoryId, currency, note, refunds, tags, transaction, transactionDate]);

  const validatePayload = (): { payload: UpdateTransactionPayload | null; message: string | null } => {
    if (!transactionDate.trim()) {
      return { payload: null, message: "Date and time are required." };
    }

    const parsedDate = new Date(transactionDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return { payload: null, message: "Date and time are invalid." };
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount)) {
      return { payload: null, message: "Amount must be a valid number." };
    }

    if (parsedAmount === 0 && refunds.length === 0) {
      return { payload: null, message: "Amount cannot be zero." };
    }

    if (refunds.length > 0 && parsedAmount > 0) {
      return { payload: null, message: "Refunds can only be added to expense transactions." };
    }

    if (hasInvalidRefundDraft) {
      return { payload: null, message: displayedRefundError };
    }

    const nextCurrency = currency.trim().toUpperCase();
    if (nextCurrency.length === 0) {
      return { payload: null, message: "Currency is required." };
    }

    return {
      payload: {
        transactionDate: parsedDate.toISOString(),
        amount: parsedAmount,
        note: note.trim() ? note.trim() : null,
        categoryId,
        tags,
        currency: nextCurrency,
        refunds,
      },
      message: null,
    };
  };

  const handleSave = async (): Promise<void> => {
    if (!transaction || saving || deleting) {
      return;
    }

    const validation = validatePayload();
    if (!validation.payload) {
      setError(validation.message);
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const updatedTransaction = await updateTransaction(transaction.id, validation.payload);
      onSaved(updatedTransaction);
      onOpenChange(false);
    } catch (requestError) {
      setError(toErrorMessage(requestError, "Could not save transaction changes."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!transaction || saving || deleting) {
      return;
    }

    setDeleting(true);
    setError(null);

    try {
      await deleteTransaction(transaction.id);
      onDeleted(transaction.id);
      setDeleteConfirmOpen(false);
      onOpenChange(false);
    } catch (requestError) {
      setError(toErrorMessage(requestError, "Could not delete transaction."));
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenDatePicker = (): void => {
    const element = dateInputRef.current;
    if (!element) {
      return;
    }

    element.focus();
    element.click();
  };

  const handleAddRefund = (): void => {
    if (!refundAmount.trim()) {
      setRefundAddError("Enter a refund amount.");
      return;
    }

    const validationMessage = refundValidationMessage(refundAmount, amount);
    if (validationMessage) {
      setRefundAddError(validationMessage);
      return;
    }

    const transactionCents = toMoneyCents(amount);
    const refundCents = toMoneyCents(refundAmount);
    if (transactionCents === null || refundCents === null) {
      setRefundAddError("Refund amount must be greater than zero.");
      return;
    }

    const nextRefundId = Math.max(0, ...refunds.map((refund) => refund.id)) + 1;
    setRefunds((current) => [
      ...current,
      {
        id: nextRefundId,
        amount: formatMoneyCents(refundCents),
        note: refundNote.trim(),
      },
    ]);
    setAmount(formatMoneyCents(transactionCents + refundCents));
    setAddingRefund(false);
    setRefundAmount("");
    setRefundNote("");
    setRefundAddError(null);
  };

  const handleRemoveRefund = (refund: TransactionRefund): void => {
    const transactionCents = toMoneyCents(amount);
    const refundCents = toMoneyCents(refund.amount);
    if (transactionCents === null || refundCents === null) {
      return;
    }

    setRefunds((current) => current.filter((currentRefund) => currentRefund.id !== refund.id));
    setAmount(formatMoneyCents(transactionCents - refundCents));
  };

  if (presentation === "page" && !open) {
    return <></>;
  }

  const editorBody = (
    <>
      {presentation === "page" ? null : (
        <div className="flex h-8 items-center justify-center pt-2">
            <div className="h-1.5 w-12 rounded-full bg-white/25" />
        </div>
      )}

      {presentation === "page" ? (
        <header className="px-6 pt-3 pb-2 text-left">
          <h1 className="text-center text-[1.75rem] font-semibold tracking-tight text-slate-50">
            Edit Transaction
          </h1>
        </header>
      ) : (
        <DialogHeader className="px-6 pb-2 text-left">
            <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
              <button
                aria-label="Cancel editing transaction"
                className="text-lg font-medium text-[#2d8cff] transition-opacity hover:opacity-85"
                onClick={() => onOpenChange(false)}
                type="button"
              >
                Cancel
              </button>
              <DialogTitle className="text-center text-[1.75rem] font-semibold tracking-tight text-slate-50">
                Edit Transaction
              </DialogTitle>
              <span aria-hidden className="w-14" />
            </div>
            <DialogDescription className="sr-only">Update details and save changes without leaving the list.</DialogDescription>
        </DialogHeader>
      )}

          <div
            className="mt-keyboard-scroll-space flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-8 pt-3"
            data-focus-scroll-container
            data-testid="tx-edit-scroll"
          >
            {error ? (
              <Alert className="border-destructive/60 bg-destructive/10 text-destructive" variant="destructive">
                <AlertTitle>Unable to save</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col items-center justify-center py-2 text-center">
              <label className="sr-only" htmlFor="transaction-edit-amount">
                Amount
              </label>
              <div className="flex w-full max-w-md items-center justify-center gap-2">
                {normalizedCurrency === "AED" ? (
                  <span className="inline-flex size-14 shrink-0 items-center justify-center">
                    <img alt="AED symbol" className="size-10 object-contain invert" src={aedSymbol} />
                  </span>
                ) : (
                  <span aria-hidden className="shrink-0 text-4xl font-semibold text-[#2d8cff]">
                    {currencySymbol}
                  </span>
                )}
                <input
                  aria-label="Transaction amount"
                  className="h-[1.12em] min-w-0 flex-1 border-none bg-transparent p-0 text-center text-[clamp(2.25rem,11.5vw,3.5rem)] leading-[1.12] font-bold tracking-tight text-slate-100 tabular-nums outline-none [appearance:textfield] [background:transparent] [-webkit-appearance:none] focus:ring-0 focus:outline-none focus-visible:ring-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  id="transaction-edit-amount"
                  inputMode="decimal"
                  onBlur={(event) => {
                    const normalizedAmount = normalizeEditableAmount(event.target.value);
                    if (!normalizedAmount?.trim()) {
                      return;
                    }

                    const parsedAmount = Number(normalizedAmount);
                    if (Number.isFinite(parsedAmount)) {
                      const formattedAmount = formatEditableAmount(parsedAmount);
                      setAmount(hasRefunds ? withAmountSign(formattedAmount, "expense") : formattedAmount);
                    }
                  }}
                  onChange={(event) => {
                    const normalizedAmount = normalizeEditableAmount(event.target.value);
                    if (normalizedAmount !== null) {
                      setAmount(hasRefunds ? withAmountSign(normalizedAmount, "expense") : normalizedAmount);
                    }
                  }}
                  pattern="-?[0-9]*[.,]?[0-9]*"
                  type="text"
                  value={amount}
                />
              </div>
              <div aria-label="Transaction direction" className="mt-3 inline-flex rounded-xl border border-white/10 bg-white/5 p-1" role="group">
                <button
                  aria-pressed={!isExpense}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    !isExpense ? "text-white shadow-sm" : "text-slate-400 hover:text-slate-100",
                  )}
                  data-testid="tx-edit-sign-income"
                  disabled={hasRefunds}
                  onClick={() => setAmount((current) => withAmountSign(current, "income"))}
                  style={{ backgroundColor: !isExpense ? "#2d8cff" : "transparent" }}
                  type="button"
                >
                  Income
                </button>
                <button
                  aria-pressed={isExpense}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    isExpense ? "text-white shadow-sm" : "text-slate-400 hover:text-slate-100",
                  )}
                  data-testid="tx-edit-sign-expense"
                  onClick={() => setAmount((current) => withAmountSign(current, "expense"))}
                  style={{ backgroundColor: isExpense ? "#ff5465" : "transparent" }}
                  type="button"
                >
                  Expense
                </button>
              </div>
              <div className="mt-2 flex items-center justify-center gap-2 text-sm text-slate-400">
                <Input
                  aria-label="Transaction currency"
                  className="h-auto w-16 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-center text-base font-semibold tracking-wide text-slate-200 focus-visible:ring-1"
                  id="transaction-edit-currency"
                  maxLength={8}
                  onChange={(event) => setCurrency(event.target.value.toUpperCase())}
                  value={currency}
                />
                <span>• Tap to edit</span>
              </div>
            </div>

            {isExpense ? (
              <section
                aria-label="Refunds"
                className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3.5"
                data-testid="tx-edit-refunds"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-100">Refunds</p>
                  <Button
                    aria-label="Add refund"
                    className="size-7 rounded-lg bg-[#2d8cff]/10 p-0 text-lg leading-none text-[#57a7ff] hover:bg-[#2d8cff]/20 hover:text-[#7bbbff]"
                    data-testid="tx-edit-add-refund"
                    disabled={!canAddRefund || addingRefund}
                    onClick={() => {
                      setAddingRefund(true);
                      setRefundAddError(null);
                    }}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <span aria-hidden className="-translate-y-px">
                      +
                    </span>
                  </Button>
                </div>

                {refunds.length > 0 ? (
                  <Table className="mt-2 table-fixed">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="h-8 w-24 px-0 text-xs text-slate-400">Amount</TableHead>
                        <TableHead className="h-8 px-0 text-xs text-slate-400">Note</TableHead>
                        <TableHead className="h-8 w-8 px-0 text-right">
                          <span className="sr-only">Remove</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {refunds.map((refund) => (
                        <TableRow key={refund.id}>
                          <TableCell className="px-0 font-semibold tabular-nums text-slate-100">{refund.amount}</TableCell>
                          <TableCell className="truncate px-0 text-slate-300">{refund.note || "—"}</TableCell>
                          <TableCell className="px-0 text-right">
                            <Button
                              aria-label={`Remove refund ${refund.amount}`}
                              className="text-slate-400 hover:bg-[#ff5465]/10 hover:text-[#ff7180]"
                              data-testid={`tx-edit-remove-refund-${refund.id}`}
                              onClick={() => handleRemoveRefund(refund)}
                              size="icon-xs"
                              type="button"
                              variant="ghost"
                            >
                              <XIcon aria-hidden data-icon="inline-start" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : null}

                {addingRefund ? (
                  <FieldGroup className="mt-3 grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_auto] items-start gap-2 border-t border-white/10 pt-3">
                    <Field data-invalid={displayedRefundError !== null}>
                      <label className="sr-only" htmlFor="transaction-refund-amount">
                        Refund amount
                      </label>
                      <Input
                        aria-invalid={displayedRefundError !== null}
                        aria-label="Refund amount"
                        className="h-9 rounded-none border-0 bg-transparent px-0 text-slate-100 shadow-none placeholder:text-slate-500 focus-visible:bg-white/10 focus-visible:ring-0 focus-visible:ring-offset-0 aria-invalid:border-0 aria-invalid:bg-destructive/10"
                        id="transaction-refund-amount"
                        inputMode="decimal"
                        onChange={(event) => {
                          const normalizedRefundAmount = normalizeEditableAmount(event.target.value);
                          if (normalizedRefundAmount !== null) {
                            setRefundAmount(normalizedRefundAmount);
                            setRefundAddError(null);
                          }
                        }}
                        placeholder="Amount"
                        value={refundAmount}
                      />
                    </Field>
                    <Field>
                      <label className="sr-only" htmlFor="transaction-refund-note">
                        Refund note
                      </label>
                      <Input
                        aria-label="Refund note"
                        className="h-9 rounded-none border-0 bg-transparent px-0 text-slate-100 shadow-none placeholder:text-slate-500 focus-visible:bg-white/10 focus-visible:ring-0 focus-visible:ring-offset-0"
                        id="transaction-refund-note"
                        maxLength={500}
                        onChange={(event) => setRefundNote(event.target.value)}
                        placeholder="Note"
                        value={refundNote}
                      />
                    </Field>
                    <Field className="w-auto">
                      <div className="flex gap-1">
                        <Button
                          aria-label="Cancel adding refund"
                          onClick={() => {
                            setAddingRefund(false);
                            setRefundAmount("");
                            setRefundNote("");
                            setRefundAddError(null);
                          }}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <XIcon aria-hidden data-icon="inline-start" />
                        </Button>
                        <Button
                          aria-label="Confirm refund"
                          className="bg-[#2d8cff] text-white hover:bg-[#257de6]"
                          onClick={handleAddRefund}
                          size="sm"
                          type="button"
                        >
                          Add
                        </Button>
                      </div>
                    </Field>
                    {displayedRefundError ? (
                      <FieldError className="col-span-3">{displayedRefundError}</FieldError>
                    ) : null}
                  </FieldGroup>
                ) : null}
              </section>
            ) : null}

            <button
              aria-label="Open category selector"
              className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/6 px-4 py-3.5 text-left transition-colors hover:bg-white/12"
              data-testid="tx-edit-open-category"
              onClick={() => {
                if (presentation === "page" && onOpenCategoryPage) {
                  onOpenCategoryPage();
                  return;
                }
                setCategorySelectorOpen(true);
              }}
              type="button"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl shadow-[0_10px_22px_rgba(45,140,255,0.28)]"
                  style={{
                    backgroundColor: categoryPalette.backgroundColor,
                    color: categoryPalette.foregroundColor,
                  }}
                >
                  {selectedCategory ? (
                    <CategoryIconGlyph
                      category={selectedCategory}
                      className="material-symbols-outlined text-[20px]"
                      fallbackClassName="text-base font-semibold"
                    />
                  ) : (
                    <FolderPenIcon aria-hidden className="size-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Category</p>
                  <p className="truncate text-[1.625rem] font-semibold leading-tight text-slate-100">{selectedCategoryLabel}</p>
                </div>
              </div>
              <ChevronRightIcon aria-hidden className="size-5 shrink-0 text-slate-500" />
            </button>

            <button
              aria-label="Open date and time picker"
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/6 px-4 py-3.5 text-left transition-colors hover:bg-white/12"
              onClick={handleOpenDatePicker}
              type="button"
            >
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-xl bg-[#ff8a1f] text-white shadow-[0_10px_22px_rgba(255,138,31,0.25)]">
                  <CalendarDaysIcon aria-hidden className="size-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400">Date & time</p>
                  <p className="text-[1.625rem] font-semibold leading-tight text-slate-100">{transactionDateLabel}</p>
                </div>
              </div>
              <ChevronRightIcon aria-hidden className="size-5 text-slate-500" />
            </button>
            <input
              aria-label="Transaction date and time"
              className="sr-only"
              data-slot="input"
              id="transaction-edit-date"
              onChange={(event) => setTransactionDate(event.target.value)}
              ref={dateInputRef}
              type="datetime-local"
              value={transactionDate}
            />

            <button
              aria-label="Open tag selector"
              className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3.5 text-left transition-colors hover:bg-white/12"
              data-testid="tx-edit-open-tags"
              onClick={() => {
                if (presentation === "page" && onOpenTagsPage) {
                  onOpenTagsPage();
                  return;
                }
                setTagSelectorOpen(true);
              }}
              type="button"
            >
              <div className="mb-3">
                <p className="text-xs font-medium text-slate-400">Tags</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {tags.length === 0 ? (
                  <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-1.5 text-sm text-slate-400">
                    <TagsIcon aria-hidden className="mr-1.5 size-4" />
                    No tags
                  </span>
                ) : (
                  tags.slice(0, 8).map((tag, index) => (
                    <span
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#2d8cff]/15 px-3 py-1.5 text-sm font-medium text-[#57a7ff]"
                      key={`${tag}-${index}`}
                    >
                      <span className="truncate">{tag}</span>
                      <span aria-hidden className="shrink-0 text-base leading-none">
                        ×
                      </span>
                    </span>
                  ))
                )}
              </div>
            </button>

            <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3.5">
              <label className="mb-2 block text-xs font-medium text-slate-400" htmlFor="transaction-edit-note">
                Note
              </label>
              <Textarea
                aria-label="Transaction note"
                className="min-h-24 resize-none border-none bg-transparent p-0 text-base text-slate-200 shadow-none placeholder:text-slate-500 focus-visible:ring-0"
                id="transaction-edit-note"
                onChange={(event) => setNote(event.target.value)}
                placeholder="Add a description or receipt details..."
                rows={3}
                value={note}
              />
            </div>
          </div>

          <div className="shrink-0 px-6 pb-[calc(var(--mt-safe-area-inset-bottom)+1rem)]">
            <div className="flex flex-col gap-3 border-t border-white/10 pt-4">
              <Button
                className="h-14 rounded-2xl bg-[#2d8cff] text-lg font-semibold text-white hover:bg-[#257de6]"
                data-testid="tx-edit-save"
                disabled={!hasChanges || hasInvalidRefundDraft || saving || deleting}
                onClick={() => void handleSave()}
                type="button"
              >
                {saving ? (
                  <>
                    <LoaderCircleIcon aria-hidden className="animate-spin" data-icon="inline-start" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>

              <Button
                className="h-11 rounded-xl border-none text-lg font-semibold text-[#ff5465] hover:bg-[#ff5465]/10 hover:text-[#ff5465]"
                data-testid="tx-edit-delete-trigger"
                disabled={saving || deleting}
                onClick={() => setDeleteConfirmOpen(true)}
                type="button"
                variant="ghost"
              >
                <Trash2Icon aria-hidden data-icon="inline-start" />
                Delete Transaction
              </Button>
            </div>
          </div>
    </>
  );

  const isPageCategorySelectorOpen = presentation === "page" && activeSubpage === "category";
  const isPageTagSelectorOpen = presentation === "page" && activeSubpage === "tags";

  return (
    <>
      {presentation === "page" ? (
        <section
          className="mt-twa-page-safe-top fixed inset-0 z-30 flex min-h-0 w-full flex-col overflow-hidden bg-background text-foreground"
          data-transaction-id={transaction?.id}
          data-testid="tx-edit-page"
        >
          {editorBody}
        </section>
      ) : (
        <Dialog onOpenChange={onOpenChange} open={open}>
          <DialogContent
            className="mt-transaction-editor-sheet top-auto right-0 bottom-0 left-0 !flex w-full max-w-none translate-x-0 translate-y-0 !flex-col gap-0 rounded-t-[2rem] rounded-b-none border-none bg-background p-0 text-foreground shadow-[0_-24px_56px_rgba(0,0,0,0.55)] sm:max-w-md sm:rounded-t-[2.25rem] sm:rounded-b-none"
            data-testid="tx-edit-dialog"
            showCloseButton={false}
          >
            {editorBody}
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog onOpenChange={setDeleteConfirmOpen} open={deleteConfirmOpen}>
        <AlertDialogContent
          className="max-w-[calc(100%-2rem)] gap-0 overflow-hidden rounded-3xl border border-border bg-background p-0 text-foreground shadow-[0_24px_60px_rgba(0,0,0,0.58)] sm:max-w-md"
          data-testid="tx-edit-delete-confirm-dialog"
        >
          <AlertDialogHeader className="px-6 pt-6 text-left sm:text-left">
            <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-[#ff5465]/15 text-[#ff7180]">
              <Trash2Icon aria-hidden className="size-6" />
            </div>
            <AlertDialogTitle className="text-xl font-semibold tracking-tight text-slate-50">Delete this transaction?</AlertDialogTitle>
            <AlertDialogDescription className="pt-2 text-sm leading-6 text-slate-400">
              This action cannot be undone. The transaction will be removed from your history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-6 flex-row gap-3 border-t border-white/10 bg-[#12151f] px-6 py-4 sm:flex-row">
            <AlertDialogCancel
              className="mt-0 h-12 flex-1 rounded-xl border border-white/10 bg-white/5 text-base font-semibold text-slate-200 hover:bg-white/10 hover:text-white"
              disabled={deleting}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-12 flex-1 rounded-xl bg-[#ff5465] text-base font-semibold text-white hover:bg-[#eb4657]"
              data-testid="tx-edit-delete-confirm"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TransactionCategorySelectorDialog
        categories={categories}
        currentCategoryId={categoryId}
        description="Choose a category for your transaction"
        error={null}
        instantApply
        onConfirm={(nextCategoryId) => {
          setCategoryId(nextCategoryId);
          if (presentation === "page") {
            onOpenChange(false);
            return;
          }
          setCategorySelectorOpen(false);
        }}
        onOpenChange={(nextOpen) => {
          if (presentation === "page") {
            if (!nextOpen) {
              onOpenChange(false);
            }
            return;
          }
          setCategorySelectorOpen(nextOpen);
        }}
        open={isPageCategorySelectorOpen || categorySelectorOpen}
        pending={false}
        presentation={presentation === "page" ? "page" : "dialog"}
        title="Select Category"
        transactionType={isExpense ? "expense" : "income"}
      />

      <TransactionTagSelectorDialog
        availableTags={availableTags}
        description="Choose tags for your transaction"
        error={null}
        initialTags={tags}
        onConfirm={(nextTags) => {
          setTags(nextTags);
          if (presentation === "page") {
            onOpenChange(false);
            return;
          }
          setTagSelectorOpen(false);
        }}
        onOpenChange={(nextOpen) => {
          if (presentation === "page") {
            if (!nextOpen) {
              onOpenChange(false);
            }
            return;
          }
          setTagSelectorOpen(nextOpen);
        }}
        open={isPageTagSelectorOpen || tagSelectorOpen}
        pending={false}
        presentation={presentation === "page" ? "page" : "dialog"}
        title="Add tags"
      />
    </>
  );
}
