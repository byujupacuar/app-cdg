import React from 'react';
import { TextInput } from 'react-native';
import { colors } from '../theme';

export default function FormTextInput({ placeholderTextColor = colors.placeholder, style, ...props }) {
  return (
    <TextInput
      {...props}
      placeholderTextColor={placeholderTextColor}
      style={[style, { borderColor: colors.inputBorder, color: colors.ink }]}
    />
  );
}
