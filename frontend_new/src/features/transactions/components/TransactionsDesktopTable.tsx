import { memo } from "react";
import { fullDateFormatter } from "@/lib/formatters";
import { PencilLineIcon, TagsIcon } from "lucide-react";
import { getCategoryIconPalette } from "@/components/category-color";
import { CategoryIconGlyph } from "@/components/category-icon-glyph";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatSignedAmount, formatTransactionTime, isExpenseTransaction } from "@/features/transactions/utils";
import type { Transaction } from "@/types/transactions";

interface TransactionsDesktopTableProps {
  transactions: Transaction[];
  onEditCategory: (transaction: Transaction) => void;
  onEditTags: (transaction: Transaction) => void;
  onEditTransaction: (transaction: Transaction) => void;
}

export const TransactionsDesktopTable = memo(function TransactionsDesktopTable({
  transactions,
  onEditCategory,
  onEditTags,
  onEditTransaction,
}: TransactionsDesktopTableProps): JSX.Element {
  return (
    <div className="hidden md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Note</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Tags</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {transactions.map((transaction) => {
            const isPositive = !isExpenseTransaction(transaction);
            const categoryPalette = getCategoryIconPalette(transaction.category?.color, 0.16);

            return (
              <TableRow data-testid={`tx-desktop-row-${transaction.id}`} key={transaction.id}>
                <TableCell>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium">{fullDateFormatter.format(transaction.transactionDate)}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatTransactionTime(transaction.transactionDate)}
                    </span>
                  </div>
                </TableCell>

                <TableCell className="max-w-80 truncate">
                  {transaction.note?.trim() || "Untitled transaction"}
                </TableCell>

                <TableCell>
                  <Button
                    aria-label={`Change category for transaction ${transaction.id}`}
                    className="max-w-52 justify-start gap-2"
                    data-testid={`tx-desktop-category-${transaction.id}`}
                    onClick={() => onEditCategory(transaction)}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <span
                      className="flex size-6 shrink-0 items-center justify-center rounded-md"
                      style={{
                        backgroundColor: categoryPalette.backgroundColor,
                        color: categoryPalette.foregroundColor,
                      }}
                    >
                      <CategoryIconGlyph
                        category={transaction.category}
                        className="material-symbols-outlined text-[1rem] leading-none"
                        fallbackClassName="text-xs font-semibold"
                        fallbackText="?"
                      />
                    </span>
                    <span className="truncate" title={transaction.category?.name}>
                      {transaction.category?.name || "Uncategorized"}
                    </span>
                  </Button>
                </TableCell>

                <TableCell>
                  {transaction.tags.length > 0 ? (
                    <div className="flex max-w-52 flex-wrap gap-1">
                      {transaction.tags.slice(0, 3).map((tag) => (
                        <Badge className="max-w-full" key={String(transaction.id) + "-" + tag} variant="secondary">
                          <span className="truncate" title={tag}>{tag}</span>
                        </Badge>
                      ))}
                      {transaction.tags.length > 3 ? (
                        <Badge variant="outline">+{transaction.tags.length - 3}</Badge>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">No tags</span>
                  )}
                </TableCell>

                <TableCell className={isPositive ? "text-right font-semibold text-primary" : "text-right font-semibold"}>
                  {formatSignedAmount(transaction.amount, transaction.currency)}
                </TableCell>

                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      aria-label={`Edit tags for transaction ${transaction.id}`}
                      data-testid={`tx-desktop-tags-${transaction.id}`}
                      onClick={() => onEditTags(transaction)}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <TagsIcon aria-hidden />
                    </Button>
                    <Button
                      aria-label={`Edit transaction ${transaction.id}`}
                      data-testid={`tx-desktop-edit-${transaction.id}`}
                      onClick={() => onEditTransaction(transaction)}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <PencilLineIcon aria-hidden />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
});
