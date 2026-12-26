import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api_client.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../widgets/common.dart';

/// The command on its way to the car, so its button can show it. One at a time.
class RunningCommand {
  const RunningCommand(this.name, {this.waking = false});
  final String name;
  final bool waking;
  String get text => waking ? '깨우는 중' : '보내는 중';
}

class CommandRunner extends Notifier<RunningCommand?> {
  static const _attemptsAfterWake = 4;

  @override
  RunningCommand? build() => null;

  /// With [wake], a sleeping car is woken and asked again until it answers. Without it the car is left asleep.
  Future<CommandResult> send(String vehicleId, String command, {Json params = const {}, required bool wake}) async {
    state = RunningCommand(command, waking: wake);
    try {
      var result = await _post(vehicleId, command, params, wake);
      for (var i = 0; result.waking && i < _attemptsAfterWake; i++) {
        state = RunningCommand(command, waking: true);
        await Future<void>.delayed(result.retryAfter);
        result = await _post(vehicleId, command, params, true);
      }
      return result;
    } finally {
      state = null;
    }
  }

  Future<CommandResult> _post(String vehicleId, String command, Json params, bool wake) async =>
      CommandResult.fromJson(await ref.read(apiProvider).post('/vehicles/$vehicleId/commands/$command',
          body: {'params': params, 'wakeIfAsleep': wake}, timeout: ApiClient.commandTimeout) as Json);
}

final commandProvider = NotifierProvider<CommandRunner, RunningCommand?>(CommandRunner.new);

/// Sends one command and tells the person how it went. The car is woken only after they say so.
/// [action] is a verb such as '문 열기'; [done] is the sentence for success.
Future<bool> runCommand(BuildContext context, String command,
    {required String action, required String done, Json params = const {}}) =>
    runCommandIn(context, ProviderScope.containerOf(context, listen: false), command, action: action, done: done, params: params);

/// The same for a caller whose own widget is already gone, such as a closed sheet. Null [done] says nothing on success.
Future<bool> runCommandIn(BuildContext context, ProviderContainer ref, String command,
    {required String action, required String? done, Json params = const {}, bool justAnswered = false}) async {
  final vehicle = ref.read(vehicleProvider);
  if (vehicle == null || ref.read(commandProvider) != null) return false;
  final runner = ref.read(commandProvider.notifier);
  final state = ref.read(vehicleStateProvider).value;
  if (ref.read(subscriptionProvider).value?.cutOff ?? false) {
    showMessage(context, commandFailure(const CommandResult.refused('plan_required')));
    return false;
  }
  Future<bool> askToWake() => confirm(context,
      title: '차를 깨울까요?', body: '차가 자고 있습니다. 깨우면 배터리를 조금 쓰고, 깨어나는 데 1분쯤 걸릴 수 있습니다.', action: '깨워서 $action');
  try {
    var wake = false;
    // Right after an answered command the live state may still say asleep.
    if (!justAnswered && state != null && state.asleepAt(ref.read(clockProvider)())) {
      if (!await askToWake()) return false;
      wake = true;
    }
    var result = await runner.send(vehicle.id, command, params: params, wake: wake);
    if (result.asleep && !wake && !result.done) {
      if (!context.mounted || !await askToWake()) return false;
      result = await runner.send(vehicle.id, command, params: params, wake: true);
    }
    if (result.reason == 'plan_required') ref.invalidate(subscriptionProvider);
    final text = result.done ? done : commandFailure(result);
    if (text != null && context.mounted) showMessage(context, text);
    return result.done;
  } on ApiError catch (error) {
    if (context.mounted) {
      showMessage(context, error.code == 'offline' ? '연결이 끊겨 실행됐는지 확인하지 못했습니다. 차를 직접 확인해 주세요.' : messageFor(error));
    }
    return false;
  }
}
