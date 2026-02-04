import ResolveModal, { type ResolveChoice, type ResolveRule } from "../../../components/ResolveModal";

export type InboxResolveChoice = ResolveChoice;
export type InboxResolveRule = ResolveRule;
export type InboxResolveModalProps = Parameters<typeof ResolveModal>[0];

export default function InboxResolveModal(props: InboxResolveModalProps) {
  return <ResolveModal {...props} />;
}
