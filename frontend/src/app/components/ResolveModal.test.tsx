import { render, screen } from "@testing-library/react";
import ResolveModal, { ResolveChoice } from "./ResolveModal";

test("missing domains shows explanation and disables apply", () => {
  const choice: ResolveChoice = {
    domain: "",
    ruleId: "",
    applySystemTags: true,
  };

  render(
    <ResolveModal
      open
      noteId={123}
      domains={[]}
      rules={[]}
      primaryDomain={null}
      choice={choice}
      busy={false}
      error={null}
      applyDisabledReason="Невозможно разрулить: сервер не вернул список доменов. Обновите предпросмотр."
      onClose={() => undefined}
      onApply={() => undefined}
      onChange={() => undefined}
    />
  );

  expect(
    screen.getByText(
      "Невозможно разрулить: сервер не вернул список доменов. Обновите предпросмотр."
    )
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Применить выбор" })).toBeDisabled();
});
