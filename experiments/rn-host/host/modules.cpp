#include "modules.h"

#include "host.h"

#include <ReactCommon/CallInvoker.h>
#include <folly/dynamic.h>
#include <jsi/JSIDynamic.h>
#include <react/nativemodule/defaults/DefaultTurboModules.h>

#include <map>

namespace rnhost {

using namespace facebook;
using namespace facebook::react;

namespace {

// A module as a table of functions.
class Module : public TurboModule {
 public:
  using Method = std::function<jsi::Value(jsi::Runtime &, const jsi::Value *, size_t)>;

  Module(std::string name, std::shared_ptr<CallInvoker> invoker)
      : TurboModule(std::move(name), std::move(invoker)) {}

  Module &constants(folly::dynamic value) {
    methods_["getConstants"] = [value](jsi::Runtime &rt, const jsi::Value *, size_t) {
      return jsi::valueFromDynamic(rt, value);
    };
    return *this;
  }
  Module &method(const std::string &name, Method method) {
    methods_[name] = std::move(method);
    return *this;
  }
  jsi::Value get(jsi::Runtime &rt, const jsi::PropNameID &propName) override {
    auto found = methods_.find(propName.utf8(rt));
    if (found == methods_.end()) return jsi::Value::undefined();
    return jsi::Function::createFromHostFunction(
        rt, propName, 0,
        [method = found->second](jsi::Runtime &rt, const jsi::Value &, const jsi::Value *args,
                                 size_t count) { return method(rt, args, count); });
  }

 private:
  std::map<std::string, Method> methods_;
};

jsi::Value nothing(jsi::Runtime &, const jsi::Value *, size_t) {
  return jsi::Value::undefined();
}

}  // namespace

std::shared_ptr<TurboModule> getModule(const std::string &name,
                                       const std::shared_ptr<CallInvoker> &invoker,
                                       const Screen &screen) {
  auto module = std::make_shared<Module>(name, invoker);
  if (name == "PlatformConstants") {
    module->constants(folly::dynamic::object("isTesting", false)("forceTouchAvailable", false)(
        "reactNativeVersion",
        folly::dynamic::object("major", 0)("minor", 89)("patch", 1)("prerelease", nullptr))(
        "osVersion", "18.0")("systemName", "iOS")("interfaceIdiom", "phone"));
  } else if (name == "DeviceInfo") {
    folly::dynamic metrics = folly::dynamic::object("width", screen.width)(
        "height", screen.height)("scale", screen.scale)("fontScale", 1);
    module->constants(folly::dynamic::object(
        "Dimensions", folly::dynamic::object("window", metrics)("screen", metrics)));
  } else if (name == "SourceCode") {
    module->constants(folly::dynamic::object("scriptURL", "file:///main.jsbundle"));
  } else if (name == "AppState") {
    module->constants(folly::dynamic::object("initialAppState", "active"))
        .method("getCurrentAppState",
                [](jsi::Runtime &rt, const jsi::Value *args, size_t) {
                  auto state = jsi::Object(rt);
                  state.setProperty(rt, "app_state", "active");
                  args[0].asObject(rt).asFunction(rt).call(rt, state);
                  return jsi::Value::undefined();
                })
        .method("addListener", nothing)
        .method("removeListeners", nothing);
  } else if (name == "Appearance") {
    module
        ->method("getColorScheme",
                 [](jsi::Runtime &rt, const jsi::Value *, size_t) {
                   return jsi::Value(rt, jsi::String::createFromAscii(rt, "light"));
                 })
        .method("setColorScheme", nothing)
        .method("addListener", nothing)
        .method("removeListeners", nothing);
  } else if (name == "ExceptionsManager") {
    auto fatal = [](jsi::Runtime &rt, const jsi::Value *args, size_t count) {
      if (count > 0 && args[0].isString()) {
        fprintf(stderr, "JavaScript error: %s\n", args[0].asString(rt).utf8(rt).c_str());
      }
      return jsi::Value::undefined();
    };
    module->method("reportFatalException", fatal)
        .method("reportSoftException", fatal)
        .method("reportException", nothing)
        .method("dismissRedbox", nothing);
  } else if (name == "KeyboardObserver") {
    module->method("addListener", nothing).method("removeListeners", nothing);
  } else if (name == "RNHostClipboard") {
    module->method("setString", [](jsi::Runtime &rt, const jsi::Value *args, size_t) {
      auto text = args[0].asString(rt).utf8(rt);
      mainQueue.post([text] {
        backend.clipboard(reinterpret_cast<const uint8_t *>(text.data()), text.size());
      });
      return jsi::Value::undefined();
    });
  } else {
    auto defaults = DefaultTurboModules::getTurboModule(name, invoker);
    if (!defaults && getenv("RNHOST_TRACE_MODULES")) {
      fprintf(stderr, "no module %s\n", name.c_str());
    }
    return defaults;
  }
  return module;
}

}  // namespace rnhost
