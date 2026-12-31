import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/di/injection.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/core/router/router.gr.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/utils/masrafy_assets.dart';
import 'package:app/core/widgets/buttons/masrafy_gradient_button.dart';
import 'package:app/core/widgets/buttons/masrafy_social_button.dart';
import 'package:app/core/widgets/common/masrafy_logo.dart';
import 'package:app/core/widgets/common/masrafy_or_divider.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/core/widgets/common/masrafy_toast.dart';
import 'package:app/l10n/generated/app_localizations.dart';
import 'package:app/features/auth/presentation/routing/post_sign_in_route.dart';
import 'cubit/login/login_cubit.dart';

part 'login_page.dart';
