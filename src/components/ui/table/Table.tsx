import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import styles from "./table.module.css";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  width?: number | string;
}

interface TableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  emptyText?: string;
  /** Клик по строке (кнопки и ссылки внутри строки его не вызывают) */
  onRowClick?: (row: T) => void;
  /** Подпись строки для экранного диктора, например «Открыть карточку: Иванов» */
  rowLabel?: (row: T) => string;
}

/** Клик по кнопке, ссылке или полю внутри строки — это их действие, а не открытие строки */
const INTERACTIVE = "button, a, input, select, textarea, label, [role='menu'], [role='menuitem'], [role='dialog']";

function isInteractive(target: EventTarget | null, row: HTMLElement): boolean {
  if (!(target instanceof Element)) return false;
  const hit = target.closest(INTERACTIVE);
  return hit !== null && row.contains(hit);
}

function Table<T>({ columns, rows, rowKey, emptyText = "Пока ничего нет", onRowClick, rowLabel }: TableProps<T>) {
  const handleClick = (row: T) => (e: MouseEvent<HTMLTableRowElement>) => {
    if (!onRowClick || isInteractive(e.target, e.currentTarget)) return;
    onRowClick(row);
  };

  const handleKey = (row: T) => (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (!onRowClick || e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onRowClick(row);
    }
  };

  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={{ textAlign: col.align ?? "left", width: col.width }}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className={styles.empty}>
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={rowKey(row)}
                className={onRowClick ? styles.clickable : undefined}
                onClick={onRowClick ? handleClick(row) : undefined}
                onKeyDown={onRowClick ? handleKey(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={onRowClick && rowLabel ? rowLabel(row) : undefined}
              >
                {columns.map((col) => (
                  <td key={col.key} style={{ textAlign: col.align ?? "left" }}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default Table;
