// Text for React Native: its attributed strings become the text blocks the library draws, and
// Yoga's measurements go to the library. This replaces ReactCommon's placeholder TextLayoutManager.
#include "host.h"

#include <react/renderer/graphics/Color.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

namespace rnhost {

using namespace facebook::react;

uint32_t argb(const SharedColor &color) {
  if (!color) return 0;
  auto c = colorComponentsFromColor(color);
  auto byte = [](float v) { return static_cast<uint32_t>(std::lround(v * 255)); };
  return byte(c.alpha) << 24 | byte(c.red) << 16 | byte(c.green) << 8 | byte(c.blue);
}

int fontWeightOf(const TextAttributes &a) {
  if (a.fontWeight) return static_cast<int>(*a.fontWeight);
  // Expo's font names carry the weight, as in Inter_600SemiBold.
  auto at = a.fontFamily.find('_');
  int weight = at == std::string::npos ? 0 : std::atoi(a.fontFamily.c_str() + at + 1);
  return weight >= 100 && weight <= 900 ? weight : 400;
}

int fontFamilyOf(const TextAttributes &a) {
  return a.fontFamily.find("Mono") != std::string::npos || a.fontFamily == "monospace" ||
                 a.fontFamily == "Courier" || a.fontFamily == "Menlo"
             ? 1
             : 0;
}

// Only ASCII letters change case here.
static std::string transformed(std::string s, std::optional<TextTransform> transform) {
  if (!transform) return s;
  bool start = true;
  for (char &c : s) {
    auto u = static_cast<unsigned char>(c);
    if (*transform == TextTransform::Uppercase ||
        (*transform == TextTransform::Capitalize && start))
      c = static_cast<char>(std::toupper(u));
    else if (*transform == TextTransform::Lowercase)
      c = static_cast<char>(std::tolower(u));
    start = std::isspace(u);
  }
  return s;
}

void encodeText(Batch &batch, const AttributedString &text, const ParagraphAttributes &paragraph,
                float left, float top, float right, float bottom) {
  uint32_t align = 0, runs = 0;
  for (const auto &fragment : text.getFragments()) {
    if (fragment.isAttachment()) continue;
    if (runs++ == 0 && fragment.textAttributes.alignment) {
      auto a = *fragment.textAttributes.alignment;
      align = a == TextAlignment::Center ? 1 : a == TextAlignment::Right ? 2 : 0;
    }
  }
  batch.words.insert(
      batch.words.end(),
      {align, static_cast<uint32_t>(std::max(paragraph.maximumNumberOfLines, 0)),
       paragraph.ellipsizeMode == EllipsizeMode::Clip ? 0u : 1u, units(left), units(top),
       units(right), units(bottom), runs});
  for (const auto &fragment : text.getFragments()) {
    if (fragment.isAttachment()) continue;
    const auto &a = fragment.textAttributes;
    float size = std::isnan(a.fontSize) ? 14 : a.fontSize;
    uint32_t style = a.fontStyle == FontStyle::Italic ? 1 : 0;
    if (a.textDecorationLineType) {
      auto line = *a.textDecorationLineType;
      if (line == TextDecorationLineType::Underline) style |= 2;
      if (line == TextDecorationLineType::Strikethrough) style |= 4;
      if (line == TextDecorationLineType::UnderlineStrikethrough) style |= 6;
    }
    auto color = a.foregroundColor ? argb(a.foregroundColor) : 0xff000000u;
    if (!std::isnan(a.opacity) && a.opacity < 1) {
      auto alpha = static_cast<uint32_t>((color >> 24) * a.opacity);
      color = (color & 0xffffff) | alpha << 24;
    }
    batch.words.insert(
        batch.words.end(),
        {color, argb(a.backgroundColor), units(size),
         units(std::isnan(a.lineHeight) ? 0 : a.lineHeight),
         units(std::isnan(a.letterSpacing) ? 0 : a.letterSpacing),
         static_cast<uint32_t>(fontWeightOf(a)), static_cast<uint32_t>(fontFamilyOf(a)), style});
    batch.string(transformed(fragment.string, a.textTransform));
  }
}

}  // namespace rnhost

namespace facebook::react {

TextLayoutManager::TextLayoutManager(const std::shared_ptr<const ContextContainer> &)
    : textMeasureCache_(kSimpleThreadSafeCacheSizeCap) {}

TextMeasurement TextLayoutManager::measure(const AttributedStringBox &box,
                                           const ParagraphAttributes &paragraph,
                                           const TextLayoutContext &,
                                           const LayoutConstraints &constraints) const {
  const auto &text = box.getValue();
  auto measured = textMeasureCache_.get(
      {text, paragraph, constraints}, [&]() {
        rnhost::Batch batch;
        rnhost::encodeText(batch, text, paragraph, 0, 0, 0, 0);
        auto max = constraints.maximumSize.width;
        int32_t width = 0, height = 0;
        auto start = rnhost::cpuNs();
        rnhost::backend.measure(
            batch.words.data(), batch.words.size(), batch.blob.data(), batch.blob.size(),
            std::isfinite(max) ? static_cast<int32_t>(rnhost::units(max)) : -1, &width, &height);
        rnhost::stats.measureNs += rnhost::cpuNs() - start;
        rnhost::stats.measures++;
        TextMeasurement result;
        result.size = {static_cast<Float>(width) / RN_UNIT, static_cast<Float>(height) / RN_UNIT};
        for (const auto &fragment : text.getFragments()) {
          if (fragment.isAttachment()) result.attachments.push_back({});
        }
        return result;
      });
  measured.size = constraints.clamp(measured.size);
  return measured;
}

}  // namespace facebook::react
