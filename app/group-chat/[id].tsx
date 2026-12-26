import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { NamedGroupChatThread } from '@/components/chat/NamedGroupChatThread';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { spacing } from '@/constants/theme';

export default function AthleteNamedGroupChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <ScreenWrapper scrollable={false} padded={false}>
      <View style={styles.container}>
        <NamedGroupChatThread groupId={id ?? ''} />
      </View>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.md },
});
