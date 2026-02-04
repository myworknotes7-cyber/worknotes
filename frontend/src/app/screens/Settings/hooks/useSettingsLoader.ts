import { useEffect, useState } from "react";
import { getRules, type UserRules } from "../../../api/rules";
import { listDomainRules, type DomainRule } from "../../../api/domains";
import { getSubscription, getTributeLinks, type Subscription, type TributeLinks } from "../../../api/subscription";

export default function useSettingsLoader(token: string) {
  const [rules, setRulesState] = useState<UserRules | null>(null);
  const [domainRules, setDomainRules] = useState<DomainRule[]>([]);
  const [sub, setSub] = useState<Subscription | null>(null);
  const [links, setLinks] = useState<TributeLinks | null>(null);

  useEffect(() => {
    (async () => {
      const [r, dr, s, l] = await Promise.all([
        getRules(token),
        listDomainRules(token),
        getSubscription(token),
        getTributeLinks(token),
      ]);
      setSub(s);
      setLinks(l);
      setRulesState(r);
      setDomainRules(dr);
    })();
  }, [token]);

  return {
    rules,
    setRulesState,
    domainRules,
    setDomainRules,
    sub,
    setSub,
    links,
    setLinks,
  };
}
