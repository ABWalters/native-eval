// Runs the React Native app's own screens on QuickJS, sending each commit to the host as a tree.
// First, before React loads.
import "./prelude.ts";
import * as std from "qjs:std";
import Reconciler from "react-reconciler";
import { DefaultEventPriority } from "react-reconciler/constants";
import App from "#app";
import { receive, send } from "./stdio.ts";
import { trace } from "./trace.ts";
import { encoder, isTextLeaf, type Child, type Instance, type Props, type TextLeaf } from "./encode.ts";

type Container = { children: Instance[] };
type HostConfig = Reconciler.HostConfig<
  string,
  Props,
  Container,
  Instance,
  TextLeaf,
  never,
  never,
  never,
  never,
  Instance,
  Record<string, never>,
  never,
  ReturnType<typeof setTimeout>,
  number,
  never,
  never,
  never,
  never,
  unknown,
  unknown
>;
type SupportedHostConfig = Pick<
  HostConfig,
  | "rendererVersion"
  | "rendererPackageName"
  | "extraDevToolsConfig"
  | "getRootHostContext"
  | "getChildHostContext"
  | "supportsMutation"
  | "supportsPersistence"
  | "supportsHydration"
  | "createInstance"
  | "createTextInstance"
  | "appendInitialChild"
  | "appendChild"
  | "appendChildToContainer"
  | "insertBefore"
  | "insertInContainerBefore"
  | "removeChild"
  | "removeChildFromContainer"
  | "clearContainer"
  | "commitUpdate"
  | "commitTextUpdate"
  | "finalizeInitialChildren"
  | "shouldSetTextContent"
  | "prepareForCommit"
  | "resetAfterCommit"
  | "getPublicInstance"
  | "getCurrentUpdatePriority"
  | "setCurrentUpdatePriority"
  | "resolveUpdatePriority"
  | "resolveEventType"
  | "resolveEventTimeStamp"
  | "trackSchedulerEvent"
  | "scheduleTimeout"
  | "cancelTimeout"
  | "noTimeout"
  | "isPrimaryRenderer"
  | "supportsMicrotasks"
  | "scheduleMicrotask"
  | "detachDeletedInstance"
>;

let nextId = 1;
const presses = new Map<number, () => void>();
const lists = new Map<number, (first: number, last: number) => void>();
const encode = encoder(presses, lists, send);
let updatePriority = DefaultEventPriority;
const inputs = new Map<number, Instance>();
const host = {
  rendererVersion: "19.3.0",
  rendererPackageName: "native-eval-react-blood",
  extraDevToolsConfig: null,
  getRootHostContext: () => ({}),
  getChildHostContext: () => ({}),
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  createInstance(type: string, props: Props): Instance {
    const instance = { id: nextId++, type, props, children: [] };
    if (type === "TextInput") inputs.set(instance.id, instance);
    return instance;
  },
  createTextInstance(text: string): TextLeaf {
    return { text };
  },
  appendInitialChild(parent: Instance, child: Child) {
    parent.children.push(child);
  },
  appendChild(parent: Instance | Container, child: Child) {
    if ("id" in parent) {
      parent.children.push(child);
    } else if (!isTextLeaf(child)) {
      parent.children.push(child);
    }
  },
  appendChildToContainer(container: Container, child: Child) {
    if (isTextLeaf(child)) return;
    container.children.push(child);
  },
  insertBefore(parent: Instance, child: Child, before: Child) {
    parent.children.splice(parent.children.indexOf(before), 0, child);
  },
  insertInContainerBefore(container: Container, child: Child, before: Instance) {
    if (isTextLeaf(child)) return;
    container.children.splice(container.children.indexOf(before), 0, child);
  },
  removeChild(parent: Instance | Container, child: Instance) {
    const index = parent.children.indexOf(child);
    if (index >= 0) parent.children.splice(index, 1);
    presses.delete(child.id);
  },
  removeChildFromContainer(container: Container, child: Instance) {
    const index = container.children.indexOf(child);
    if (index >= 0) container.children.splice(index, 1);
    presses.delete(child.id);
  },
  clearContainer(container: Container) {
    container.children = [];
  },
  commitUpdate(instance: Instance, _type: string, _old: Props, next: Props) {
    instance.props = next;
  },
  commitTextUpdate(instance: TextLeaf, _oldText: string, newText: string) {
    instance.text = newText;
  },
  finalizeInitialChildren: () => false,
  shouldSetTextContent: () => false,
  prepareForCommit: () => null,
  resetAfterCommit(container: Container) {
    trace("committed");
    const child = container.children[0];
    const tree = child ? encode(child) : null;
    trace("encoded");
    if (tree) send({ cmd: "replace_tree", tree });
  },
  getPublicInstance: (instance: Instance) => instance,
  getCurrentUpdatePriority: () => updatePriority,
  setCurrentUpdatePriority(priority: number) {
    updatePriority = priority;
  },
  resolveUpdatePriority: () => DefaultEventPriority,
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
  trackSchedulerEvent() {},
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  isPrimaryRenderer: false,
  supportsMicrotasks: true,
  scheduleMicrotask: queueMicrotask,
  detachDeletedInstance(instance: Instance) {
    presses.delete(instance.id);
    inputs.delete(instance.id);
    // The host keeps a list's rows until told otherwise.
    if (lists.delete(instance.id)) send({ cmd: "drop", id: instance.id });
  },
} satisfies SupportedHostConfig;

// The full DefinitelyTyped config includes unsupported browser/experimental hooks.
trace("loaded");
const reconciler = Reconciler(host as unknown as HostConfig);
const container: Container = { children: [] };
const root = reconciler.createContainer(
  container,
  0,
  null,
  false,
  null,
  "",
  console.error,
  console.error,
  console.error,
  () => undefined,
  null,
);
reconciler.updateContainer(<App />, root, null, () => undefined);

// The checklist asks for a reply to every event, sent once React has settled.
const acknowledge = std.getenv("PR_ACK");

receive((line) => {
  const event = JSON.parse(line) as {
    type: string; id: number; value?: string; seq?: number; first: number; last: number;
  };
  if (event.type === "press") presses.get(event.id)?.();
  if (event.type === "range") lists.get(event.id)?.(event.first, event.last);
  const field = event.type === "input" ? inputs.get(event.id) : undefined;
  if (field) {
    field.seq = event.seq;
    (field.props.onChangeText as ((text: string) => void) | undefined)?.(event.value ?? "");
  }
  if (acknowledge) setTimeout(() => send({ done: true }), 20);
});
