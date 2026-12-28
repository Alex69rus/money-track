import { memo } from "react";
import { PlusIcon, TagsIcon } from "lucide-react";
import { getCategoryIconPalette } from "@/components/category-color";
import { CategoryIconGlyph } from "@/components/category-icon-glyph";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  formatSignedAmount,
  formatTransactionTime,
  groupTransactionsByDay,
  isExpenseTransaction,
} from "@/features/transactions/utils";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/types/transactions";

interface TransactionsMobileListProps {
  transactions: Transaction[];
  onEditCategory: (transaction: Transaction) => void;
  onEditTags: (transaction: Transaction) => void;
  onEditTransaction: (transaction: Transaction) => void;
}

function amountClassName(transaction: Transaction): string {
  if (!isExpenseTransaction(transaction)) {
    return "text-sm font-bold text-primary";
  }

  return "text-sm font-bold text-foreground";
}

export const TransactionsMobileList = memo(function TransactionsMobileList({
  transactions,
  onEditCategory,
  onEditTags,
  onEditTransaction,
}: TransactionsMobileListProps): JSX.Element {
  const groups = groupTransactionsByDay(transactions);

  return (
    <div className="flex flex-col gap-6 md:hidden">
      {groups.map((group) => (
        <section className="flex flex-col gap-2" key={group.key}>
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {group.label}
            </h3>
            <p className="text-xs text-muted-foreground">
              {formatSignedAmount(group.total, group.transactions[0]?.currency ?? "AED")}
            </p>
          </div>

          <Card className="overflow-hidden rounded-xl border-border/70 bg-card/70 py-0">
            <CardContent className="p-0">
              <ul className="divide-y divide-[#253a56]/75">
                {group.transactions.map((transaction) => {
                  const hasSelectedCategory = transaction.categoryId !== null;
                  const hasTags = transaction.tags.length > 0;
                  const categoryPalette = getCategoryIconPalette(transaction.category?.color, 0.16);
                  return (
                    <li
                      className="relative px-4 py-3.5"
                      data-testid={`tx-mobile-row-${transaction.id}`}
                      key={transaction.id}
                    >
                      <button
                        aria-label={`Edit transaction ${transaction.id}`}
                        className="absolute inset-0 z-0 rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        data-testid={`tx-mobile-edit-${transaction.id}`}
                        onClick={() => onEditTransaction(transaction)}
                        type="button"
                      />

                      <div className="pointer-events-none relative z-10 flex min-w-0 items-start gap-3">
                        <button
                          aria-label={
                            hasSelectedCategory
                              ? `Change category for transaction ${transaction.id}`
                              : `Choose category for transaction ${transaction.id}`
                          }
                          className="pointer-events-auto mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-2xl transition-opacity hover:opacity-85"
                          data-testid={`tx-mobile-category-${transaction.id}`}
                          onClick={() => onEditCategory(transaction)}
                          style={{
                            backgroundColor: categoryPalette.backgroundColor,
                            color: categoryPalette.foregroundColor,
                          }}
                          type="button"
                        >
                          <CategoryIconGlyph
                            category={transaction.category}
                            className="material-symbols-outlined text-[18px]"
                            dataTestId={hasSelectedCategory ? `tx-mobile-category-initials-${transaction.id}` : undefined}
                            fallbackClassName={hasSelectedCategory ? "text-[0.7rem] leading-none font-bold tracking-tight" : "text-base font-semibold"}
                            fallbackText={hasSelectedCategory ? "•" : "?"}
                          />
                        </button>

                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="min-w-0 flex-1 truncate text-sm font-medium">
                              {transaction.note?.trim() || transaction.category?.name || "Untitled transaction"}
                            </p>
                            <p
                              className={`${amountClassName(transaction)} shrink-0 whitespace-nowrap tabular-nums`}
                              data-testid={`tx-mobile-amount-${transaction.id}`}
                            >
                              {formatSignedAmount(transaction.amount, transaction.currency)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="shrink-0">{formatTransactionTime(transaction.transactionDate)}</span>
                            {transaction.category ? <span className="min-w-0 truncate">• {transaction.category.name}</span> : null}
                          </div>

                          <div className="flex items-center gap-2">
                            {hasTags ? (
                              <div className="flex min-w-0 flex-wrap gap-1">
                                {transaction.tags.slice(0, 3).map((tag) => (
                                  <Badge asChild className="pointer-events-auto max-w-full rounded-md text-[10px]" key={`${transaction.id}-${tag}`} variant="secondary">
                                    <button
                                      aria-label={`#${tag}. Edit tags for transaction ${transaction.id}`}
                                      onClick={() => onEditTags(transaction)}
                                      type="button"
                                    >
                                      <span className="truncate">#{tag}</span>
                                    </button>
                                  </Badge>
                                ))}
                                {transaction.tags.length > 3 ? (
                                  <Badge className="rounded-md text-[10px]" variant="outline">
                                    +{transaction.tags.length - 3}
                                  </Badge>
                                ) : null}
                              </div>
                            ) : null}
                            <button
                              aria-label={
                                hasTags
                                  ? `Edit tags for transaction ${transaction.id}`
                                  : `No tags. Add tags for transaction ${transaction.id}`
                              }
                              className={cn(
                                "pointer-events-auto shrink-0 items-center rounded-full",
                                hasTags
                                  ? "flex size-4 justify-center bg-primary/20 text-primary"
                                  : "inline-flex gap-1 border border-transparent bg-muted px-2 py-0.5 text-xs text-[10px] font-medium whitespace-nowrap text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                              )}
                              data-testid={`tx-mobile-tags-${transaction.id}`}
                              onClick={() => onEditTags(transaction)}
                              type="button"
                            >
                              {hasTags ? (
                                <PlusIcon aria-hidden className="size-3" />
                              ) : (
                                <>
                                  <TagsIcon aria-hidden className="size-3" />
                                  No tags
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </section>
      ))}
    </div>
  );
});
