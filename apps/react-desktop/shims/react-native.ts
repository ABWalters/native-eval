// The parts of `react-native` the app imports. Components are names the renderer knows.
export const View = "View";
export const Text = "Text";
export const Pressable = "Pressable";
export const ScrollView = "ScrollView";
export const TextInput = "TextInput";
export const Platform = { OS: "linux" };
export const StyleSheet = { create: <T,>(styles: T): T => styles };
export { FlatList } from "./flat-list.tsx";
