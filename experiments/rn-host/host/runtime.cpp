// Follows react-native-gtk's ReactHost (MIT, see NOTICE), without GTK.
#include "runtime.h"

#include <ReactCommon/TurboModuleBinding.h>
#include <cxxreact/JSBigString.h>
#include <logger/react_native_log.h>
#include <react/featureflags/ReactNativeFeatureFlags.h>
#include <react/featureflags/ReactNativeFeatureFlagsOverridesOSSStable.h>
#include <react/renderer/animationbackend/AnimationChoreographer.h>
#include <react/renderer/componentregistry/ComponentDescriptorProviderRegistry.h>
#include <react/renderer/componentregistry/native/NativeComponentRegistryBinding.h>
#include <react/renderer/components/iostextinput/TextInputComponentDescriptor.h>
#include <react/renderer/components/scrollview/ScrollContentViewComponentDescriptor.h>
#include <react/renderer/components/scrollview/ScrollViewComponentDescriptor.h>
#include <react/renderer/components/text/ParagraphComponentDescriptor.h>
#include <react/renderer/components/text/RawTextComponentDescriptor.h>
#include <react/renderer/components/text/TextComponentDescriptor.h>
#include <react/renderer/components/view/ViewComponentDescriptor.h>
#include <react/renderer/runtimescheduler/RuntimeScheduler.h>
#include <react/renderer/scheduler/Scheduler.h>
#include <react/renderer/scheduler/SchedulerDelegate.h>
#include <react/renderer/scheduler/SurfaceManager.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <react/runtime/JSRuntimeBindings.h>
#include <react/runtime/ReactInstance.h>
#include <react/runtime/TimerManager.h>
#include <react/runtime/hermes/HermesInstance.h>
#include <react/utils/ContextContainer.h>

#include <fstream>
#include <sstream>

namespace rnhost {

using namespace facebook;
using namespace facebook::react;

namespace {

constexpr SurfaceId kSurface = 1;

// Views take their configs from their JavaScript, not from the host.
class Flags : public ReactNativeFeatureFlagsOverridesOSSStable {
 public:
  bool useNativeViewConfigsInBridgelessMode() override { return false; }
};

// Events reach JavaScript after the input that made them.
class Beat : public EventBeat {
 public:
  using EventBeat::EventBeat;
  void request() const override {
    EventBeat::request();
    mainQueue.post([this, owner = ownerBox_] {
      if (auto alive = owner->owner.lock()) induce();
    });
  }
};

// Animations are left out, so no frames are ever asked for.
class Choreographer : public AnimationChoreographer {
 public:
  void resume() override {}
  void pause() override {}
};

// What the scheduler tells the platform. Called on either thread.
class Delegate : public SchedulerDelegate {
 public:
  Delegate(Mounting &mounting) : mounting_(mounting) {}
  // Set on the drawing thread; queued work then does nothing.
  std::shared_ptr<bool> alive = std::make_shared<bool>(true);
  Scheduler *scheduler = nullptr;

  void schedulerShouldRenderTransactions(
      const std::shared_ptr<const MountingCoordinator> &coordinator) override {
    mainQueue.post([this, coordinator, alive = alive] {
      if (!*alive) return;
      auto start = nowNs();
      if (auto transaction = coordinator->pullTransaction()) {
        mounting_.apply(*transaction);
        stats.applyNs += nowNs() - start;
        scheduler->reportMount(coordinator->getSurfaceId());
      }
    });
  }
  void schedulerDidDispatchCommand(const ShadowView &view, const std::string &name,
                                   const folly::dynamic &args) override {
    mainQueue.post([this, tag = view.tag, name, args, alive = alive] {
      if (*alive) mounting_.command(tag, name, args);
    });
  }
  void schedulerDidFinishTransaction(
      const std::shared_ptr<const MountingCoordinator> &) override {}
  void schedulerShouldMergeReactRevision(SurfaceId) override {}
  void schedulerDidRequestPreliminaryViewAllocation(const ShadowNode &) override {}
  void schedulerDidSetIsJSResponder(const ShadowView &, bool, bool) override {}
  void schedulerDidSendAccessibilityEvent(const ShadowView &, const std::string &) override {}
  void schedulerShouldSynchronouslyUpdateViewOnUIThread(Tag, const folly::dynamic &) override {}
  void schedulerDidUpdateShadowTree(const std::unordered_map<Tag, folly::dynamic> &) override {}
  void schedulerDidCaptureViewSnapshot(Tag, SurfaceId) override {}
  void schedulerDidSetViewSnapshot(Tag, Tag, SurfaceId) override {}
  void schedulerDidClearPendingSnapshots() override {}

 private:
  Mounting &mounting_;
};

void logJavaScript(const std::string &message, unsigned int level) {
  if (level >= ReactNativeLogLevelWarning) fprintf(stderr, "js: %s\n", message.c_str());
}

}  // namespace

// Members go in reverse order: the scheduler before the runtime.
struct Runtime::Instance {
  std::shared_ptr<JsThread> jsThread;
  std::unique_ptr<ReactInstance> react;
  std::unique_ptr<Delegate> delegate;
  std::unique_ptr<Scheduler> scheduler;
  std::unique_ptr<SurfaceManager> surfaces;
};

Runtime::Runtime(std::string bundle, Screen screen, Mounting &mounting)
    : bundle_(std::move(bundle)), screen_(screen), mounting_(mounting) {
  static bool flags = [] {
    ReactNativeFeatureFlags::override(std::make_unique<Flags>());
    return true;
  }();
  (void)flags;
}

Runtime::~Runtime() { stop(); }

void Runtime::stop() {
  if (!instance_) return;
  *instance_->delegate->alive = false;
  instance_->surfaces->stopAllSurfaces();
  // Lets JavaScript finish unmounting before its thread stops.
  instance_->jsThread->runOnQueueSync([] {});
  instance_->jsThread->quitSynchronous();
  // Drops what the old instance queued while it can still be named.
  mainQueue.drain();
  instance_->surfaces.reset();
  instance_->scheduler.reset();
  instance_->react.reset();
  instance_.reset();
  mounting_.clear();
}

void Runtime::start() {
  std::ifstream file(bundle_, std::ios::binary);
  std::stringstream script;
  script << file.rdbuf();
  if (!file) {
    fprintf(stderr, "cannot read %s\n", bundle_.c_str());
    exit(2);
  }

  instance_ = std::make_unique<Instance>();
  auto &instance = *instance_;
  instance.jsThread = std::make_shared<JsThread>();
  auto timers = std::make_unique<Timers>(instance.jsThread);
  auto *timerRegistry = timers.get();
  auto timerManager = std::make_shared<TimerManager>(std::move(timers));
  timerRegistry->setManager(timerManager);
  auto onError = [](jsi::Runtime &, const JsErrorHandler::ProcessedError &error) {
    fprintf(stderr, "JavaScript error: %s\n", error.message.c_str());
    if (error.isFatal) _exit(3);
  };
  instance.react = std::make_unique<ReactInstance>(
      HermesInstance::createJSRuntime(nullptr, instance.jsThread, false), instance.jsThread,
      timerManager, onError);
  auto &react = *instance.react;
  timerManager->setRuntimeExecutor(react.getBufferedRuntimeExecutor());

  auto context = std::make_shared<const ContextContainer>();
  context->insert(RuntimeSchedulerKey,
                  std::weak_ptr<RuntimeScheduler>(react.getRuntimeScheduler()));

  auto providers = std::make_shared<ComponentDescriptorProviderRegistry>();
  providers->add(concreteComponentDescriptorProvider<ViewComponentDescriptor>());
  providers->add(concreteComponentDescriptorProvider<ParagraphComponentDescriptor>());
  providers->add(concreteComponentDescriptorProvider<TextComponentDescriptor>());
  providers->add(concreteComponentDescriptorProvider<RawTextComponentDescriptor>());
  providers->add(concreteComponentDescriptorProvider<ScrollViewComponentDescriptor>());
  providers->add(concreteComponentDescriptorProvider<ScrollContentViewComponentDescriptor>());
  providers->add(concreteComponentDescriptorProvider<TextInputComponentDescriptor>());

  SchedulerToolbox toolbox;
  toolbox.animationChoreographer = std::make_shared<Choreographer>();
  toolbox.contextContainer = context;
  toolbox.runtimeExecutor = react.getBufferedRuntimeExecutor();
  toolbox.bridgelessBindingsExecutor = react.getUnbufferedRuntimeExecutor();
  toolbox.componentRegistryFactory = [providers](const EventDispatcher::Weak &dispatcher,
                                                 const std::shared_ptr<const ContextContainer>
                                                     &container) {
    return providers->createComponentDescriptorRegistry({dispatcher, container, nullptr});
  };
  toolbox.eventBeatFactory = [scheduler = react.getRuntimeScheduler()](
                                 std::shared_ptr<EventBeat::OwnerBox> owner)
      -> std::unique_ptr<EventBeat> {
    return std::make_unique<Beat>(std::move(owner), *scheduler);
  };
  instance.delegate = std::make_unique<Delegate>(mounting_);
  instance.scheduler =
      std::make_unique<Scheduler>(toolbox, nullptr, instance.delegate.get());
  instance.delegate->scheduler = instance.scheduler.get();
  instance.surfaces = std::make_unique<SurfaceManager>(*instance.scheduler);

  auto invoker = react.createJSCallInvoker();
  react.initializeRuntime({}, [invoker, screen = screen_](jsi::Runtime &runtime) {
    bindNativeLogger(runtime, logJavaScript);
    bindHasComponentProvider(runtime, [](const std::string &name) {
      return name == "View" || name == "Paragraph" || name == "Text" || name == "RawText" ||
             name == "ScrollView" || name == "ScrollContentView" || name == "TextInput";
    });
    auto modules = std::make_shared<std::map<std::string, std::shared_ptr<TurboModule>>>();
    TurboModuleBinding::install(
        runtime,
        [invoker, screen, modules](jsi::Runtime &,
                                   const std::string &name) -> std::shared_ptr<TurboModule> {
          auto &module = (*modules)[name];
          if (!module) module = getModule(name, invoker, screen);
          return module;
        });
  });

  mounting_.start(kSurface, screen_.width, screen_.height);
  LayoutConstraints constraints;
  constraints.minimumSize = constraints.maximumSize = {screen_.width, screen_.height};
  constraints.layoutDirection = LayoutDirection::LeftToRight;
  LayoutContext layout;
  layout.pointScaleFactor = screen_.scale;
  instance.surfaces->startSurface(kSurface, "main", folly::dynamic::object(), constraints,
                                  layout);
  react.loadScript(std::make_unique<JSBigStdString>(script.str()), "file:///main.jsbundle");
}

void Runtime::reload() {
  stop();
  start();
}

void Runtime::flushEvents() { mainQueue.drain(); }

}  // namespace rnhost
