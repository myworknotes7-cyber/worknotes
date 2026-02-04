import { useCallback, useMemo } from "react";
import type { ResolveChoice, ResolveRule } from "../../../components/ResolveModal";

export default function useInboxDomainRulesUI(params: {
  resolveChoice: ResolveChoice;
  rulesForDomain: (domain: string) => ResolveRule[];
  domains: string[];
  createRuleOpen: boolean;
  createRuleMode: "domain" | "type" | "extension";
  createRuleDomain: string;
  createRuleTarget: string;
  createRuleTag: string;
  createRuleFileKind: string;
  createRuleBusy: boolean;
  openCreateRule: () => void;
  closeCreateRule: () => void;
  setCreateRuleMode: (mode: "domain" | "type" | "extension") => void;
  setCreateRuleDomain: (value: string) => void;
  setCreateRuleTarget: (value: string) => void;
  setCreateRuleTag: (value: string) => void;
  setCreateRuleFileKind: (value: string) => void;
  applyCreateRule: () => Promise<void>;
}) {
  const {
    resolveChoice,
    rulesForDomain,
    domains,
    createRuleOpen,
    createRuleMode,
    createRuleDomain,
    createRuleTarget,
    createRuleTag,
    createRuleFileKind,
    createRuleBusy,
    openCreateRule,
    closeCreateRule,
    setCreateRuleMode,
    setCreateRuleDomain,
    setCreateRuleTarget,
    setCreateRuleTag,
    setCreateRuleFileKind,
    applyCreateRule,
  } = params;

  const resolveRules = useMemo(() => rulesForDomain(resolveChoice.domain), [resolveChoice.domain, rulesForDomain]);
  const onCreateRule = useCallback(() => {
    openCreateRule();
  }, [openCreateRule]);
  const onSubmitCreateRule = useCallback(() => {
    void applyCreateRule();
  }, [applyCreateRule]);

  const createRuleModalProps = useMemo(
    () => ({
      open: createRuleOpen,
      mode: createRuleMode,
      domain: createRuleDomain,
      target: createRuleTarget,
      tag: createRuleTag,
      fileKind: createRuleFileKind,
      domains,
      busy: createRuleBusy,
      onClose: closeCreateRule,
      onModeChange: setCreateRuleMode,
      onDomainChange: setCreateRuleDomain,
      onTargetChange: setCreateRuleTarget,
      onTagChange: setCreateRuleTag,
      onFileKindChange: setCreateRuleFileKind,
      onSubmit: onSubmitCreateRule,
    }),
    [
      createRuleBusy,
      createRuleDomain,
      createRuleFileKind,
      createRuleMode,
      createRuleOpen,
      createRuleTag,
      createRuleTarget,
      domains,
      closeCreateRule,
      onSubmitCreateRule,
      setCreateRuleDomain,
      setCreateRuleFileKind,
      setCreateRuleMode,
      setCreateRuleTag,
      setCreateRuleTarget,
    ]
  );

  return { resolveRules, onCreateRule, createRuleModalProps };
}
