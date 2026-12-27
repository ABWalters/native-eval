// The library's input, turned into React Native's events, and scrolling.
#include "mounting.h"

#include <react/renderer/components/scrollview/ScrollViewEventEmitter.h>
#include <react/renderer/components/scrollview/ScrollViewState.h>
#include <react/renderer/components/iostextinput/TextInputProps.h>
#include <react/renderer/components/textinput/TextInputEventEmitter.h>
#include <react/renderer/components/view/TouchEventEmitter.h>
#include <react/renderer/core/ConcreteState.h>

#include <algorithm>

namespace rnhost {

namespace {

// The bytes of the UTF-8 character at `at`.
size_t charBytes(const std::string &s, size_t at) {
  size_t end = at + 1;
  while (end < s.size() && (s[end] & 0xc0) == 0x80) end++;
  return end - at;
}

// Length as `maxLength` counts it: UTF-16 units.
long units16(const std::string &s) {
  long count = 0;
  for (size_t at = 0; at < s.size(); at += charBytes(s, at)) count += charBytes(s, at) == 4 ? 2 : 1;
  return count;
}

// `after` with as much of what was inserted into `before` as `max` allows.
std::string limited(const std::string &before, const std::string &after, int max) {
  long length = units16(after);
  if (length <= max || length <= units16(before)) return after;
  size_t head = 0, tail = 0, shortest = std::min(before.size(), after.size());
  while (head < shortest && before[head] == after[head]) head++;
  while (head > 0 && head < after.size() && (after[head] & 0xc0) == 0x80) head--;
  while (tail < shortest - head && before[before.size() - 1 - tail] == after[after.size() - 1 - tail])
    tail++;
  while (tail > 0 && (after[after.size() - tail] & 0xc0) == 0x80) tail--;
  std::string start = after.substr(0, head), end = after.substr(after.size() - tail);
  long room = max - units16(start) - units16(end);
  size_t at = head;
  while (at < after.size() - tail) {
    size_t n = charBytes(after, at);
    room -= n == 4 ? 2 : 1;
    if (room < 0) break;
    at += n;
  }
  return start + after.substr(head, at - head) + end;
}

}  // namespace

using namespace facebook::react;

std::pair<float, float> Mounting::origin(Tag tag) {
  float x = 0, y = 0;
  for (auto *node = find(tag); node && node->view.tag != root_;) {
    x += node->view.layoutMetrics.frame.origin.x;
    y += node->view.layoutMetrics.frame.origin.y;
    node = find(node->parent);
    if (node) x -= node->scrollX, y -= node->scrollY;
  }
  return {x, y};
}

// The deepest node at (x, y), in the coordinates of `tag`'s parent.
Tag Mounting::hit(Tag tag, float x, float y) {
  auto *node = find(tag);
  if (!node) return 0;
  const auto &frame = node->view.layoutMetrics.frame;
  float localX = x - frame.origin.x, localY = y - frame.origin.y;
  bool inside = localX >= 0 && localY >= 0 && localX < frame.size.width &&
                localY < frame.size.height;
  if (!inside && node->kind == RN_KIND_SCROLL) return 0;
  for (auto child = node->children.rbegin(); child != node->children.rend(); ++child) {
    if (auto found = hit(*child, localX + node->scrollX, localY + node->scrollY)) return found;
  }
  return inside ? tag : 0;
}

void Mounting::scrollTo(Batch &batch, Node &node, float x, float y, bool force) {
  if (!node.view.state) return;
  auto state = std::static_pointer_cast<const ConcreteState<ScrollViewState>>(node.view.state);
  auto content = state->getData().getContentSize();
  auto size = node.view.layoutMetrics.frame.size;
  x = std::clamp(x, 0.f, std::max(content.width - size.width, 0.f));
  y = std::clamp(y, 0.f, std::max(content.height - size.height, 0.f));
  if (x == node.scrollX && y == node.scrollY) return;
  (void)force;
  node.scrollX = x;
  node.scrollY = y;
  batch.op(RN_SCROLL, {static_cast<uint32_t>(node.view.tag), units(x), units(y)});

  auto data = state->getData();
  data.contentOffset = {x, y};
  state->updateState(std::move(data));

  if (auto emitter =
          std::dynamic_pointer_cast<const ScrollViewEventEmitter>(node.view.eventEmitter)) {
    ScrollEvent event;
    event.contentSize = content;
    event.contentOffset = {x, y};
    event.containerSize = size;
    event.zoomScale = 1;
    emitter->onScroll(event);
  }
}

void Mounting::wheel(float x, float y, float dx, float dy) {
  for (auto *node = find(hit(root_, x, y)); node; node = find(node->parent)) {
    if (node->kind != RN_KIND_SCROLL) continue;
    float beforeX = node->scrollX, beforeY = node->scrollY;
    Batch batch;
    scrollTo(batch, *node, beforeX + dx, beforeY + dy, false);
    send(batch);
    if (node->scrollX != beforeX || node->scrollY != beforeY) return;
  }
}

void Mounting::pointer(int phase, Tag tag, float x, float y) {
  if (getenv("RNHOST_TRACE")) fprintf(stderr, "pointer %d tag %d at %.0f,%.0f\n", phase, tag, x, y);
  if (phase == 0) {
    touched_ = tag;
    auto [ox, oy] = origin(tag);
    touchX_ = ox, touchY_ = oy;
  }
  auto *node = find(touched_);
  if (!node || !node->view.eventEmitter) return;
  auto emitter = std::dynamic_pointer_cast<const TouchEventEmitter>(node->view.eventEmitter);
  if (!emitter) return;
  Touch touch;
  touch.identifier = 0;
  touch.target = touched_;
  touch.pagePoint = {x, y};
  touch.offsetPoint = {x - touchX_, y - touchY_};
  touch.screenPoint = {x, y};
  touch.timeStamp = HighResTimeStamp::now();
  touch.timestamp = static_cast<Float>(touch.timeStamp.toDOMHighResTimeStamp() / 1000);
  TouchEvent event;
  event.changedTouches.insert(touch);
  event.targetTouches.insert(touch);
  if (phase == 0) {
    event.touches.insert(touch);
    emitter->onTouchStart(std::move(event));
    return;
  }
  if (phase == 1) {
    emitter->onTouchEnd(std::move(event));
  } else {
    emitter->onTouchCancel(std::move(event));
  }
  touched_ = 0;
}

void Mounting::text(Tag tag, std::string value) {
  auto *node = find(tag);
  if (!node || node->kind != RN_KIND_INPUT || node->value == value) return;
  const auto &props = static_cast<const TextInputProps &>(*node->view.props);
  std::string kept = limited(node->value, value, props.maxLength);
  bool cut = kept != value;
  if (kept == node->value && cut) {  // nothing fitted: put the field back, and report no change
    node->serial++;
    Batch batch;
    encodeInput(batch, *node);
    send(batch);
    return;
  }
  node->value = std::move(kept);
  node->eventCount++;
  if (cut) {
    node->serial++;
    Batch batch;
    encodeInput(batch, *node);
    send(batch);
  }
  if (auto emitter =
          std::dynamic_pointer_cast<const TextInputEventEmitter>(node->view.eventEmitter)) {
    TextInputEventEmitter::Metrics metrics{};
    metrics.text = node->value;
    metrics.eventCount = node->eventCount;
    metrics.target = tag;
    emitter->onChange(metrics);
  }
}

void Mounting::submit(Tag tag) {
  auto *node = find(tag);
  if (!node) return;
  auto emitter = std::dynamic_pointer_cast<const TextInputEventEmitter>(node->view.eventEmitter);
  if (!emitter) return;
  TextInputEventEmitter::Metrics metrics{};
  metrics.text = node->value;
  metrics.eventCount = node->eventCount;
  metrics.target = tag;
  emitter->onSubmitEditing(metrics);
}

void Mounting::focus(Tag tag, bool focused) {
  auto *node = find(tag);
  if (!node) return;
  auto emitter = std::dynamic_pointer_cast<const TextInputEventEmitter>(node->view.eventEmitter);
  if (!emitter) return;
  TextInputEventEmitter::Metrics metrics{};
  metrics.text = node->value;
  metrics.eventCount = node->eventCount;
  metrics.target = tag;
  if (focused) {
    emitter->onFocus(metrics);
  } else {
    emitter->onBlur(metrics);
    emitter->onEndEditing(metrics);
  }
}

}  // namespace rnhost
