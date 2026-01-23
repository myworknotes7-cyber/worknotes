import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import AutoProcessToast from "../AutoProcessToast";

const renderWithRouter = (ui: ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("AutoProcessToast", () => {
  it("отображает обработанные и необработанные заметки", () => {
    renderWithRouter(<AutoProcessToast processedCount={5} failedCount={2} onClose={() => {}} />);

    expect(screen.getByText(/5 заметок обработано/i)).toBeInTheDocument();
    expect(screen.getByText(/2 заметок не удалось/i)).toBeInTheDocument();
  });

  it("показывает fallback когда данных нет", () => {
    renderWithRouter(<AutoProcessToast onClose={() => {}} />);

    expect(screen.getAllByText(/Авторазбор завершён/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Нет новых изменений/i)).toBeInTheDocument();
  });

  it("закрывается по клику на крестик", () => {
    const onClose = vi.fn();
    renderWithRouter(<AutoProcessToast processedCount={1} failedCount={1} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: /закрыть/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it("закрывается по клику на кнопки действий", () => {
    const onClose = vi.fn();
    renderWithRouter(<AutoProcessToast processedCount={1} failedCount={1} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: /Смотреть обработанные/i }));
    fireEvent.click(screen.getByRole("button", { name: /Перейти в ручной разбор/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
