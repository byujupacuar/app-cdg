import React from 'react';
import { TextInput } from 'react-native';
import { useTheme } from '../theme';

export default function FormTextInput({ placeholderTextColor, style, ...props }) {
  const { colors } = useTheme();
  return (
    <TextInput
      {...props}
      placeholderTextColor={placeholderTextColor || colors.placeholder}
      style={[style, { borderColor: colors.inputBorder, color: colors.ink }]}
    />
  );
}
