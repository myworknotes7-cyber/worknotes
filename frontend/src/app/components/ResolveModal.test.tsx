import { render, screen } from "@testing-library/react";
import ResolveModal, { ResolveChoice } from "./ResolveModal";

test("missing domains disables apply without message", () => {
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
      domainsMessage={null}
      choice={choice}
      busy={false}
      error={null}
      applyDisabledReason={null}
      onRetryDomains={() => undefined}
      onClose={() => undefined}
      onApply={() => undefined}
      onChange={() => undefined}
    />
  );

  expect(screen.queryByText("Домены не созданы. Создайте хотя бы один домен, чтобы разруливать файлы.")).toBeNull();
  expect(screen.getByRole("button", { name: "Применить выбор" })).toBeDisabled();
});
