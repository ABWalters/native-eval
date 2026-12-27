// The mounted tree and the ops made from it. Input handling is in input.cpp.
#include "mounting.h"

#include <react/renderer/components/iostextinput/TextInputProps.h>
#include <react/renderer/components/scrollview/ScrollViewShadowNode.h>
#include <react/renderer/components/text/ParagraphState.h>
#include <react/renderer/components/textinput/TextInputState.h>
#include <react/renderer/components/view/ViewProps.h>

#include <algorithm>

namespace rnhost {

using namespace facebook::react;

namespace {

int kindOf(const ShadowView &view) {
  std::string_view name = view.componentName;
  if (name == "Paragraph") return RN_KIND_TEXT;
  if (name == "ScrollView") return RN_KIND_SCROLL;
  if (name == "TextInput") return RN_KIND_INPUT;
  return RN_KIND_VIEW;
}

}  // namespace

Mounting::Node *Mounting::find(Tag tag) {
  auto found = nodes_.find(tag);
  return found == nodes_.end() ? nullptr : &found->second;
}

bool Mounting::hasText(const std::string &needle) const {
  for (const auto &[tag, node] : nodes_) {
    if (node.kind != RN_KIND_TEXT || !node.view.state) continue;
    auto state = std::static_pointer_cast<const ConcreteState<ParagraphState>>(node.view.state);
    if (state->getData().attributedString.getString().find(needle) != std::string::npos) {
      return true;
    }
  }
  return false;
}

void Mounting::send(Batch &batch) {
  if (batch.words.empty()) return;
  auto start = cpuNs();
  backend.apply(batch.words.data(), batch.words.size(), batch.blob.data(), batch.blob.size());
  auto spent = cpuNs() - start;
  stats.applyNs += spent;
  stats.callbackApplyNs += spent;
  stats.applies++;
}

void Mounting::start(SurfaceId root, float width, float height) {
  root_ = root;
  auto &node = nodes_[root];
  node.view.tag = root;
  node.view.layoutMetrics.frame.size = {width, height};
  Batch batch;
  batch.op(RN_CREATE, {static_cast<uint32_t>(root), RN_KIND_VIEW});
  auto at = batch.begin(RN_NODE);
  batch.words.push_back(root);
  batch.words.insert(batch.words.end(), {0, 0, units(width), units(height), RN_CLIP, 0xffffffffu,
                                         1000});
  batch.words.resize(at + 3 + RN_NODE_WORDS, 0);
  batch.end(at);
  batch.op(RN_ROOT, {static_cast<uint32_t>(root)});
  send(batch);
}

void Mounting::clear() {
  nodes_.clear();
  touched_ = 0;
  Batch batch;
  batch.op(RN_CLEAR, {});
  send(batch);
}

void Mounting::encode(Batch &batch, Node &node) {
  const auto &view = node.view;
  const auto &props = static_cast<const ViewProps &>(*view.props);
  const auto &metrics = view.layoutMetrics;
  const auto &frame = metrics.frame;
  auto borders = props.resolveBorderMetrics(metrics);

  uint32_t flags = 0;
  if (props.getClipsContentToBounds() || node.kind == RN_KIND_SCROLL) flags |= RN_CLIP;
  if (props.pointerEvents == PointerEventsMode::None) flags |= RN_POINTER_NONE;
  if (props.pointerEvents == PointerEventsMode::BoxNone) flags |= RN_POINTER_BOX_NONE;
  if (props.pointerEvents == PointerEventsMode::BoxOnly) flags |= RN_POINTER_BOX_ONLY;
  if (metrics.displayType == DisplayType::None) flags |= RN_HIDDEN;

  uint32_t shadow = 0;
  float dx = 0, dy = 0, blur = 0;
  if (!props.boxShadow.empty()) {
    const auto &s = props.boxShadow.front();
    shadow = argb(s.color);
    dx = s.offsetX, dy = s.offsetY, blur = s.blurRadius;
  } else if (props.shadowOpacity > 0) {
    shadow = argb(props.shadowColor);
    auto alpha = static_cast<uint32_t>((shadow >> 24) * std::min(props.shadowOpacity, 1.f));
    shadow = (shadow & 0xffffff) | alpha << 24;
    dx = props.shadowOffset.width, dy = props.shadowOffset.height;
    blur = props.shadowRadius * 2;
  }

  auto radius = [](const CornerRadii &r) { return units(r.horizontal); };
  batch.op(RN_NODE,
           {static_cast<uint32_t>(view.tag), units(frame.origin.x), units(frame.origin.y),
            units(frame.size.width), units(frame.size.height), flags, argb(props.backgroundColor),
            static_cast<uint32_t>(std::lround(props.opacity * 1000)),
            radius(borders.borderRadii.topLeft), radius(borders.borderRadii.topRight),
            radius(borders.borderRadii.bottomRight), radius(borders.borderRadii.bottomLeft),
            units(borders.borderWidths.left), units(borders.borderWidths.top),
            units(borders.borderWidths.right), units(borders.borderWidths.bottom),
            argb(borders.borderColors.left), argb(borders.borderColors.top),
            argb(borders.borderColors.right), argb(borders.borderColors.bottom), shadow, units(dx),
            units(dy), units(blur)});

  if (node.kind == RN_KIND_TEXT && view.state) {
    auto state = std::static_pointer_cast<const ConcreteState<ParagraphState>>(view.state);
    const auto &data = state->getData();
    auto at = batch.begin(RN_TEXT);
    batch.words.push_back(view.tag);
    const auto &insets = metrics.contentInsets;
    encodeText(batch, data.attributedString, data.paragraphAttributes, insets.left, insets.top,
               insets.right, insets.bottom);
    batch.end(at);
  }
  if (node.kind == RN_KIND_INPUT) encodeInput(batch, node);
}

void Mounting::encodeInput(Batch &batch, Node &node) {
  const auto &props = static_cast<const TextInputProps &>(*node.view.props);
  if (props.text != node.propValue) {
    node.propValue = props.text;
    if (props.mostRecentEventCount >= node.eventCount && props.text != node.value) {
      node.value = props.text;
      node.serial++;
    }
  }
  const auto &a = props.textAttributes;
  float size = std::isnan(a.fontSize) ? 14 : a.fontSize;
  const auto &insets = node.view.layoutMetrics.contentInsets;
  auto submit = props.getNonDefaultSubmitBehavior();
  uint32_t flags = (props.multiline ? RN_INPUT_MULTILINE : 0u) |
                   (props.traits.editable ? RN_INPUT_EDITABLE : 0u) |
                   (props.traits.secureTextEntry ? RN_INPUT_SECURE : 0u) |
                   (submit != SubmitBehavior::Newline ? RN_INPUT_SUBMITS : 0u) |
                   (submit == SubmitBehavior::BlurAndSubmit ? RN_INPUT_BLURS : 0u) |
                   (props.autoFocus ? RN_INPUT_AUTOFOCUS : 0u);
  auto at = batch.begin(RN_INPUT);
  batch.words.push_back(node.view.tag);
  batch.string(node.value);
  batch.string(props.placeholder);
  batch.words.insert(
      batch.words.end(),
      {argb(props.placeholderTextColor),
       a.foregroundColor ? argb(a.foregroundColor) : 0xff000000u, units(size),
       static_cast<uint32_t>(fontWeightOf(a)), static_cast<uint32_t>(fontFamilyOf(a)),
       flags, units(insets.left), units(insets.top),
       units(insets.right), units(insets.bottom), node.serial});
  batch.end(at);
}

void Mounting::apply(const MountingTransaction &transaction) {
  Batch batch;
  std::vector<Tag> scrollers;
  for (const auto &mutation : transaction.getMutations()) {
    switch (mutation.type) {
      case ShadowViewMutation::Create: {
        const auto &view = mutation.newChildShadowView;
        auto &node = nodes_[view.tag];
        node = Node{};
        node.view = view;
        node.kind = kindOf(view);
        batch.op(RN_CREATE,
                 {static_cast<uint32_t>(view.tag), static_cast<uint32_t>(node.kind)});
        encode(batch, node);
        break;
      }
      case ShadowViewMutation::Delete: {
        auto tag = mutation.oldChildShadowView.tag;
        nodes_.erase(tag);
        if (touched_ == tag) touched_ = 0;
        batch.op(RN_DELETE, {static_cast<uint32_t>(tag)});
        break;
      }
      case ShadowViewMutation::Insert: {
        auto tag = mutation.newChildShadowView.tag;
        auto *parent = find(mutation.parentTag);
        auto *node = find(tag);
        if (!parent || !node) break;
        auto index = std::min<size_t>(mutation.index, parent->children.size());
        parent->children.insert(parent->children.begin() + index, tag);
        node->parent = mutation.parentTag;
        batch.op(RN_INSERT, {static_cast<uint32_t>(mutation.parentTag),
                             static_cast<uint32_t>(tag), static_cast<uint32_t>(index)});
        break;
      }
      case ShadowViewMutation::Remove: {
        auto tag = mutation.oldChildShadowView.tag;
        auto *parent = find(mutation.parentTag);
        if (!parent) break;
        auto &children = parent->children;
        auto child = std::find(children.begin(), children.end(), tag);
        if (child == children.end()) break;
        batch.op(RN_REMOVE,
                 {static_cast<uint32_t>(mutation.parentTag), static_cast<uint32_t>(tag),
                  static_cast<uint32_t>(child - children.begin())});
        children.erase(child);
        break;
      }
      case ShadowViewMutation::Update: {
        auto *node = find(mutation.newChildShadowView.tag);
        if (!node) break;
        node->view = mutation.newChildShadowView;
        // The root's box is the window's, set in start().
        if (node->view.tag != root_) encode(batch, *node);
        break;
      }
    }
  }
  // A list that shrank must not stay scrolled past its end.
  for (auto &[tag, node] : nodes_) {
    if (node.kind == RN_KIND_SCROLL && (node.scrollX > 0 || node.scrollY > 0)) {
      scrollTo(batch, node, node.scrollX, node.scrollY, false);
    }
  }
  send(batch);
  if (const char *path = getenv("RNHOST_BOXES")) writeBoxes(path);
}

// One line per node in tree order: depth, kind, then its box in points from the window's corner,
// before any scrolling.
void Mounting::writeBoxes(const char *path) const {
  FILE *file = fopen(path, "w");
  if (!file) return;
  std::function<void(Tag, int, float, float)> walk = [&](Tag tag, int depth, float x, float y) {
    auto found = nodes_.find(tag);
    if (found == nodes_.end()) return;
    const auto &node = found->second;
    const auto &frame = node.view.layoutMetrics.frame;
    x += frame.origin.x;
    y += frame.origin.y;
    fprintf(file, "%d %d %.2f %.2f %.2f %.2f\n", depth, node.kind, x, y, frame.size.width,
            frame.size.height);
    for (auto child : node.children) walk(child, depth + 1, x, y);
  };
  walk(root_, 0, 0, 0);
  fclose(file);
}

void Mounting::command(Tag tag, const std::string &name, const folly::dynamic &args) {
  auto *node = find(tag);
  if (!node) return;
  Batch batch;
  if (node->kind == RN_KIND_SCROLL && name == "scrollTo") {
    scrollTo(batch, *node, args[0].asDouble(), args[1].asDouble(), true);
  } else if (node->kind == RN_KIND_SCROLL && name == "scrollToEnd") {
    scrollTo(batch, *node, node->scrollX, 1e12f, true);
  } else if (name == "focus" || name == "blur") {
    batch.op(RN_FOCUS, {static_cast<uint32_t>(tag), name == "focus" ? 1u : 0u});
  } else if (name == "setTextAndSelection" && node->kind == RN_KIND_INPUT) {
    if (args[0].asInt() >= node->eventCount && args[1].isString() &&
        args[1].getString() != node->value) {
      node->value = args[1].getString();
      node->serial++;
      encodeInput(batch, *node);
    }
  }
  send(batch);
}

}  // namespace rnhost
