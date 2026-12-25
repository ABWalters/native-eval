// The library's input, turned into React Native's events, and scrolling.
#include "mounting.h"

#include <react/renderer/components/scrollview/ScrollViewEventEmitter.h>
#include <react/renderer/components/scrollview/ScrollViewState.h>
#include <react/renderer/components/textinput/TextInputEventEmitter.h>
#include <react/renderer/components/view/TouchEventEmitter.h>
#include <react/renderer/core/ConcreteState.h>

#include <algorithm>

namespace rnhost {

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
  node->value = std::move(value);
  node->eventCount++;
  if (auto emitter =
          std::dynamic_pointer_cast<const TextInputEventEmitter>(node->view.eventEmitter)) {
    TextInputEventEmitter::Metrics metrics{};
    metrics.text = node->value;
    metrics.eventCount = node->eventCount;
    metrics.target = tag;
    emitter->onChange(metrics);
  }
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
