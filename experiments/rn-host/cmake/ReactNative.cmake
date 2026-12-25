# Adds React Native's C++ core, ReactCommon, using its own CMake files. The
# module list follows Fantom's tester
# (private/react-native-fantom/tester/CMakeLists.txt), minus its test-only
# modules (fantomtestspecificmethods, and cputime for benchmarks).
#
# Defines RN_LIBRARIES: everything an executable has to link. Most of these are object libraries,
# whose objects only reach the targets that link them directly, so the list cannot be wrapped in
# one target.
#
# Expects REACT_COMMON_DIR to be set and Dependencies.cmake to be included first.
# From react-native-gtk (MIT, see NOTICE).

include_guard(GLOBAL)

# Marks everything below as React Native's own build, which allows private
# includes.
add_compile_definitions(RN_BUILDING)

# Android-only glue that some ReactCommon modules link.
add_library(glog_init INTERFACE)

set(react_common_modules
  callinvoker
  cxxreact
  devtoolsruntimesettings
  hermes/executor
  hermes/inspector-modern
  jserrorhandler
  jsi
  jsiexecutor
  jsinspector-modern
  jsinspector-modern/cdp
  jsinspector-modern/network
  jsinspector-modern/tracing
  jsitooling
  logger
  oscompat
  react/bridging
  react/cxxstableapi
  react/debug
  react/featureflags
  react/nativemodule/core
  react/nativemodule/defaults
  react/nativemodule/devtoolsruntimesettings
  react/nativemodule/dom
  react/nativemodule/featureflags
  react/nativemodule/idlecallbacks
  react/nativemodule/intersectionobserver
  react/nativemodule/microtasks
  react/nativemodule/mutationobserver
  react/nativemodule/resizeobserver
  react/nativemodule/viewtransition
  react/nativemodule/webperformance
  react/networking
  react/performance/cdpmetrics
  react/performance/timeline
  react/renderer/animated
  react/renderer/animationbackend
  react/renderer/animations
  react/renderer/attributedstring
  react/renderer/bridging
  react/renderer/componentregistry
  react/renderer/componentregistry/native
  react/renderer/components/image
  react/renderer/components/legacyviewmanagerinterop
  react/renderer/components/modal
  react/renderer/components/root
  react/renderer/components/scrollview
  react/renderer/components/text
  react/renderer/components/unimplementedview
  react/renderer/consistency
  react/renderer/core
  react/renderer/css
  react/renderer/debug
  react/renderer/dom
  react/renderer/leakchecker
  react/renderer/mapbuffer
  react/renderer/mounting
  react/renderer/observers/events
  react/renderer/observers/intersection
  react/renderer/observers/mutation
  react/renderer/observers/resize
  react/renderer/runtimescheduler
  react/renderer/scheduler
  react/renderer/telemetry
  react/renderer/uimanager
  react/renderer/viewtransition
  react/renderer/uimanager/consistency
  react/runtime
  react/runtime/hermes
  react/timing
  react/utils
  reactperflogger
  runtimeexecutor
  yoga)

foreach(module IN LISTS react_common_modules)
  add_subdirectory("${REACT_COMMON_DIR}/${module}" "ReactCommon/${module}")
endforeach()

# Libraries that depend on Yoga through its JNI name.
add_library(yoga ALIAS yogacore)

include("${REACT_COMMON_DIR}/cmake-utils/react-native-flags.cmake")

# Graphics and views: ReactCommon's plain C++ flavour.
foreach(module graphics components/view imagemanager)
  add_subdirectory("${REACT_COMMON_DIR}/react/renderer/${module}" "ReactCommon/react/renderer/${module}")
endforeach()

# Text layout: ReactCommon's shared sources. host/text.cpp implements measuring, in place of the
# placeholder in ReactCommon's platform/cxx.
set(textlayoutmanager_dir "${REACT_COMMON_DIR}/react/renderer/textlayoutmanager")
file(GLOB textlayoutmanager_SRC CONFIGURE_DEPENDS "${textlayoutmanager_dir}/*.cpp")
add_library(react_renderer_textlayoutmanager OBJECT ${textlayoutmanager_SRC})
target_include_directories(react_renderer_textlayoutmanager
  PUBLIC "${textlayoutmanager_dir}" "${REACT_COMMON_DIR}" "${textlayoutmanager_dir}/platform/cxx")
target_link_libraries(react_renderer_textlayoutmanager
  glog folly_runtime react_cxxstableapi react_debug react_renderer_attributedstring
  react_renderer_componentregistry react_renderer_core react_renderer_debug
  react_renderer_graphics react_renderer_mapbuffer react_renderer_mounting
  react_renderer_telemetry react_utils yoga)
target_compile_reactnative_options(react_renderer_textlayoutmanager PRIVATE)

# TextInput: its iOS flavour, which is plain C++ and the one iOS JavaScript uses.
set(textinput_dir "${REACT_COMMON_DIR}/react/renderer/components/textinput")
file(GLOB rrc_textinput_SRC CONFIGURE_DEPENDS
  "${textinput_dir}/*.cpp"
  "${textinput_dir}/platform/ios/react/renderer/components/iostextinput/*.cpp")
add_library(rrc_textinput OBJECT ${rrc_textinput_SRC})
target_include_directories(rrc_textinput PUBLIC "${textinput_dir}" "${textinput_dir}/platform/ios")
target_link_libraries(rrc_textinput
  glog folly_runtime jsi react_cxxstableapi react_debug react_renderer_attributedstring
  react_renderer_componentregistry react_renderer_core react_renderer_debug
  react_renderer_graphics react_renderer_imagemanager react_renderer_mapbuffer
  react_renderer_mounting react_renderer_textlayoutmanager react_renderer_uimanager react_utils
  rrc_image rrc_text rrc_view yoga)
target_compile_reactnative_options(rrc_textinput PRIVATE)

set(RN_LIBRARIES
  # third-party
  boost
  double-conversion
  fmt
  folly_runtime
  glog

  # Hermes
  hermes-engine::hermesvm

  # codegen
  react_codegen_rncore

  # ReactCommon
  bridgeless
  bridgelesshermes
  devtoolsruntimesettings
  hermes_executor_common
  hermes_inspector_modern
  jserrorhandler
  jsi
  jsinspector
  jsinspector_cdp
  jsinspector_network
  jsinspector_tracing
  jsireact
  jsitooling
  logger
  oscompat
  react_bridging
  react_cxxreact
  react_debug
  react_featureflags
  react_nativemodule_core
  react_nativemodule_defaults
  react_nativemodule_devtoolsruntimesettings
  react_nativemodule_dom
  react_nativemodule_featureflags
  react_nativemodule_idlecallbacks
  react_nativemodule_intersectionobserver
  react_nativemodule_microtasks
  react_nativemodule_mutationobserver
  react_nativemodule_resizeobserver
  react_nativemodule_viewtransition
  react_nativemodule_webperformance
  react_networking
  react_performance_cdpmetrics
  react_performance_timeline
  react_renderer_animated
  react_renderer_animationbackend
  react_renderer_animations
  react_renderer_attributedstring
  react_renderer_componentregistry
  react_renderer_consistency
  react_renderer_core
  react_renderer_css
  react_renderer_debug
  react_renderer_dom
  react_renderer_graphics
  react_renderer_imagemanager
  react_renderer_leakchecker
  react_renderer_mapbuffer
  react_renderer_mounting
  react_renderer_observers_events
  react_renderer_observers_intersection
  react_renderer_observers_mutation
  react_renderer_observers_resize
  react_renderer_runtimescheduler
  react_renderer_scheduler
  react_renderer_telemetry
  react_renderer_textlayoutmanager
  react_renderer_uimanager
  react_renderer_uimanager_consistency
  react_utils
  reactperflogger
  rrc_image
  rrc_legacyviewmanagerinterop
  rrc_modal
  rrc_native
  rrc_root
  rrc_scrollview
  rrc_text
  rrc_textinput
  rrc_unimplementedview
  rrc_view
  runtimeexecutor
  yogacore)
