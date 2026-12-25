// The native modules React Native's iOS JavaScript asks for, and the clipboard.
#pragma once

#include <ReactCommon/TurboModule.h>

#include <memory>
#include <string>

namespace rnhost {

struct Screen {
  float width = 390, height = 844, scale = 1;
};

std::shared_ptr<facebook::react::TurboModule> getModule(
    const std::string &name, const std::shared_ptr<facebook::react::CallInvoker> &invoker,
    const Screen &screen);

}  // namespace rnhost
