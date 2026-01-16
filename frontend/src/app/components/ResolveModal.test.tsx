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
      mode="single"
      noteId={123}
      targetIds={[123]}
      domains={[]}
      domainsStatus="ready"
      domainsError={null}
      rules={[]}
      primaryDomain={null}
      previewTitle="#123"
      domainsMessage="Домены не созданы. Создайте хотя бы один домен, чтобы разруливать файлы."
      choice={choice}
      busy={false}
      error={null}
      applyDisabledReason="Домены не созданы. Создайте хотя бы один домен, чтобы разруливать файлы."
      onRetryDomains={() => undefined}
      onClose={() => undefined}
      onApply={() => undefined}
      onChange={() => undefined}
    />
  );

  expect(screen.getByText("Домены не созданы. Создайте хотя бы один домен, чтобы разруливать файлы.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Применить выбор" })).toBeDisabled();
});
