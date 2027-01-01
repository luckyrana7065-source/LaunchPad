import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { spacing } from '@/theme/tokens';
import type { Role } from '../../types';
import { resolveOwnRole, similarRoles } from '../custom-role';
import { LIMITS } from '../schema';
import type { StepProps } from '../steps/types';
import { Chip, ChipGroup } from './chip';

/**
 * The form for a role we don't list. Kept short so it stays above the keyboard on small phones.
 * onDone: Back. onAdded: a role was added or picked (onDone when not given).
 */
export function AddRole({
  answers,
  roles,
  dispatch,
  onDone,
  onAdded = onDone,
}: Pick<StepProps, 'answers' | 'dispatch'> & { roles: Role[]; onDone: () => void; onAdded?: () => void }) {
  const { t } = useTranslation(['onboarding', 'common']);
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);

  const own = resolveOwnRole(text, roles, answers);
  const similar = similarRoles(text, roles, answers.interestedRoleIds);
  // One letter in, "too short" is no help yet: say it only if they try to add it.
  const error =
    own.kind === 'problem' && (tried || own.problem !== 'short')
      ? t(`roles.ownProblem.${own.problem}`, { min: LIMITS.customRoleMin, max: LIMITS.customRoleMax, own: LIMITS.customRoles, total: LIMITS.roles })
      : null;

  const add = () => {
    if (own.kind === 'add') dispatch({ type: 'addCustomRole', name: own.name });
    else if (own.kind === 'pick') dispatch({ type: 'toggleRole', id: own.id });
    else return setTried(true);
    onAdded();
  };

  return (
    <>
      <TextField
        label={t('roles.addLabel')}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setTried(false);
        }}
        placeholder={t('roles.addPlaceholder')}
        autoFocus
        autoCapitalize="words"
        autoCorrect={false}
        // A little past the limit, so a long paste shows why it can't be added instead of being cut off.
        maxLength={LIMITS.customRoleMax + 20}
        returnKeyType="done"
        // The keyboard stays up when there is something to correct.
        submitBehavior="submit"
        onSubmitEditing={add}
        error={error}
        testID="add-role-input"
      />
      {similar.length > 0 ? (
        <View style={styles.similar}>
          <Text variant="caption" muted>
            {t('roles.similar')}
          </Text>
          <ChipGroup label={t('roles.similar')}>
            {similar.map((r) => (
              <Chip
                key={r.id}
                label={r.title}
                selected={false}
                disabled={answers.customRoles.length + answers.interestedRoleIds.length >= LIMITS.roles}
                onPress={() => {
                  dispatch({ type: 'toggleRole', id: r.id });
                  onAdded();
                }}
                testID={`similar-${r.id}`}
              />
            ))}
          </ChipGroup>
        </View>
      ) : null}
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button title={t('common:actions.back')} variant="secondary" onPress={onDone} testID="add-role-back" />
        </View>
        <View style={styles.action}>
          <Button title={t('roles.addAction')} onPress={add} disabled={own.kind !== 'add' && own.kind !== 'pick'} testID="add-role-save" />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  similar: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: { flex: 1 },
});
