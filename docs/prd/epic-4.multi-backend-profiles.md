# Epic 4: Multiple Backend Profiles

## Status

Draft

## Epic

Allow users to define multiple backend profiles in configuration. They can
choose one at launch time and avoid editing config files by hand.

## Outcomes / Acceptance Criteria

1. Users can define multiple named profiles in config.
   - For example `profile.default`.
2. A profile can override backend URL, ports, and credentials.
3. Users can select a profile via CLI flag and see the active profile in logs.
4. The config precedence order remains predictable for users who do not use
   profiles.

## Related PRD Sections

- Post-MVP Enhancements: multiple backend profiles with profile selection at
  runtime.
