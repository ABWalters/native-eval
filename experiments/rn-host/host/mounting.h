// The views React Native mounted: kept as a tree, sent to the library as ops, and the target of
// its input. Scroll offsets live here, so scrolling is the same with every library. Drawing thread
// only.
#pragma once

#include "host.h"

#include <react/renderer/mounting/MountingTransaction.h>
#include <react/renderer/mounting/ShadowView.h>

#include <functional>
#include <unordered_map>

namespace rnhost {

class Mounting {
 public:
  void start(facebook::react::SurfaceId root, float width, float height);
  void clear();
  void apply(const facebook::react::MountingTransaction &transaction);
  void command(facebook::react::Tag tag, const std::string &name, const folly::dynamic &args);

  void pointer(int phase, facebook::react::Tag tag, float x, float y);
  void wheel(float x, float y, float dx, float dy);
  void text(facebook::react::Tag tag, std::string value);
  void focus(facebook::react::Tag tag, bool focused);
  void submit(facebook::react::Tag tag);

  size_t size() const { return nodes_.size(); }
  bool hasText(const std::string &needle) const;

 private:
  struct Node {
    facebook::react::ShadowView view;
    facebook::react::Tag parent = 0;
    std::vector<facebook::react::Tag> children;
    int kind = RN_KIND_VIEW;
    float scrollX = 0, scrollY = 0;
    std::string value;  // what a text field holds
    std::string propValue;
    uint32_t serial = 0;
    int eventCount = 0;
  };

  Node *find(facebook::react::Tag tag);
  void encode(Batch &batch, Node &node);
  void encodeInput(Batch &batch, Node &node);
  void scrollTo(Batch &batch, Node &node, float x, float y, bool force);
  void send(Batch &batch);
  void writeBoxes(const char *path) const;
  std::pair<float, float> origin(facebook::react::Tag tag);
  facebook::react::Tag hit(facebook::react::Tag tag, float x, float y);

  std::unordered_map<facebook::react::Tag, Node> nodes_;
  facebook::react::Tag root_ = 0;
  facebook::react::Tag touched_ = 0;
  float touchX_ = 0, touchY_ = 0;
};

}  // namespace rnhost
