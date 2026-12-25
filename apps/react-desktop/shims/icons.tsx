// The app's Lucide icons as line drawings, with a character each for hosts that cannot draw lines.
import React from "react";
import { iconLines, type Shape } from "../renderer/icon-lines.ts";
import { __iconNode as ArrowDownNode } from "lucide-react-native/icons/arrow-down";
import { __iconNode as ArrowLeftNode } from "lucide-react-native/icons/arrow-left";
import { __iconNode as ArrowUpNode } from "lucide-react-native/icons/arrow-up";
import { __iconNode as CheckNode } from "lucide-react-native/icons/check";
import { __iconNode as ChevronDownNode } from "lucide-react-native/icons/chevron-down";
import { __iconNode as ChevronRightNode } from "lucide-react-native/icons/chevron-right";
import { __iconNode as CircleQuestionMarkNode } from "lucide-react-native/icons/circle-question-mark";
import { __iconNode as CopyNode } from "lucide-react-native/icons/copy";
import { __iconNode as FileNode } from "lucide-react-native/icons/file";
import { __iconNode as FileTextNode } from "lucide-react-native/icons/file-text";
import { __iconNode as GitCompareNode } from "lucide-react-native/icons/git-compare";
import { __iconNode as LayersNode } from "lucide-react-native/icons/layers";
import { __iconNode as LayoutListNode } from "lucide-react-native/icons/layout-list";
import { __iconNode as MessageSquareNode } from "lucide-react-native/icons/message-square";
import { __iconNode as MessageSquarePlusNode } from "lucide-react-native/icons/message-square-plus";
import { __iconNode as PencilNode } from "lucide-react-native/icons/pencil";
import { __iconNode as PlusNode } from "lucide-react-native/icons/plus";
import { __iconNode as SettingsNode } from "lucide-react-native/icons/settings";
import { __iconNode as SlidersHorizontalNode } from "lucide-react-native/icons/sliders-horizontal";
import { __iconNode as XNode } from "lucide-react-native/icons/x";

function icon(shapes: unknown, glyph: string) {
  const lines = iconLines(shapes as Shape[]);
  return ({ color, size = 24, strokeWidth = 2 }:
    { color?: string; size?: number; strokeWidth?: number }) =>
    React.createElement("Icon", { style: { color, fontSize: size }, glyph, icon: { size, width: strokeWidth, lines } });
}

export const ArrowDown = icon(ArrowDownNode, "↓");
export const ArrowLeft = icon(ArrowLeftNode, "←");
export const ArrowUp = icon(ArrowUpNode, "↑");
export const Check = icon(CheckNode, "✓");
export const ChevronDown = icon(ChevronDownNode, "∨");
export const ChevronRight = icon(ChevronRightNode, "›");
export const CircleQuestionMark = icon(CircleQuestionMarkNode, "?");
export const Copy = icon(CopyNode, "");
export const File = icon(FileNode, "");
export const FileText = icon(FileTextNode, "");
export const GitCompare = icon(GitCompareNode, "±");
export const Layers = icon(LayersNode, "≡");
export const LayoutList = icon(LayoutListNode, "≣");
export const MessageSquare = icon(MessageSquareNode, "Note");
export const MessageSquarePlus = icon(MessageSquarePlusNode, "+");
export const Pencil = icon(PencilNode, "✎");
export const Plus = icon(PlusNode, "+");
export const Settings = icon(SettingsNode, "⚙");
export const SlidersHorizontal = icon(SlidersHorizontalNode, "≡");
export const X = icon(XNode, "×");
