import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native';
import { parseTextSize, scaleText, TEXT_SIZES, type TextSize } from '@/lib/textSize';

const KEY = 'text-size';
const Ctx = createContext<{ size: TextSize; setSize: (s: TextSize) => void }>({ size: 'normal', setSize: () => {} });

export function TextSizeProvider({ children }: { children: ReactNode }) {
  const [size, set] = useState<TextSize>('normal');
  useEffect(() => { AsyncStorage.getItem(KEY).then(v => set(parseTextSize(v)), () => { /* 못 읽으면 보통 */ }); }, []);
  const setSize = (s: TextSize) => {
    set(s);
    void AsyncStorage.setItem(KEY, s).catch(e => console.warn('글씨 크기 저장 실패', e));
  };
  return <Ctx.Provider value={{ size, setSize }}>{children}</Ctx.Provider>;
}

export const useTextSize = () => useContext(Ctx);
export const useTextScale = () => TEXT_SIZES[useContext(Ctx).size].scale;

/** 앱의 모든 글자는 react-native 대신 이 Text·TextInput을 쓴다: 글씨 크기 설정을 따른다 */
export function Text({ style, ...rest }: TextProps) {
  return <RNText style={scaleText(StyleSheet.flatten(style) ?? {}, useTextScale())} {...rest} />;
}

export function TextInput({ style, ...rest }: TextInputProps) {
  return <RNTextInput style={scaleText(StyleSheet.flatten(style) ?? {}, useTextScale())} {...rest} />;
}
