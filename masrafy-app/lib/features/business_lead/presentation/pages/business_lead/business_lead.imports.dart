import 'package:auto_route/auto_route.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/di/injection.dart';
import 'package:app/core/enums/request_state.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/buttons/masrafy_gradient_button.dart';
import 'package:app/core/widgets/buttons/masrafy_secondary_button.dart';
import 'package:app/core/widgets/common/masrafy_toast.dart';
import 'package:app/core/widgets/keyboard/masrafy_keyboard_inset.dart';
import 'package:app/l10n/generated/app_localizations.dart';
import 'business_lead_shimmer.dart';
import 'cubit/business_lead/business_lead_cubit.dart';
import 'widgets/business_lead_activity_step.dart';
import 'widgets/business_lead_contact_step.dart';
import 'widgets/business_lead_done_view.dart';
import 'widgets/business_lead_revenue_step.dart';
import 'widgets/business_lead_whatsapp.dart';

part 'business_lead_page.dart';
