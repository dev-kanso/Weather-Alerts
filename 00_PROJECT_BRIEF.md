# Project Brief — Lightweight Weather Notification Service

## Purpose

Build a lightweight, mobile-friendly web service that sends users meaningful weather notifications without requiring a conventional weather application.

The phone should not perform weather monitoring. A backend checks authorized weather sources on a schedule, evaluates user preferences, and sends a notification when a meaningful condition is detected.

The service aims to reduce app storage, unnecessary background activity, battery use, tracking, advertising, and bloat. Do not promise zero battery use or guaranteed delivery.

## Product definition

This is an independent weather notification service, not a wrapper that relies on Weather Underground or another weather app. Users should not need an account with a weather provider. The service retrieves weather data through authorized APIs and applies its own notification rules.

## Initial audience and scope

- Initial geography: United States.
- Initial location model: one user-selected location per subscriber.
- Location entry: city and state; optional ZIP code.
- No continuous GPS.
- Future support for multiple locations and international coverage may be considered after the first release.

## Core weather categories

- Extreme heat and cold.
- Heavy rain.
- High winds and damaging gusts.
- Thunderstorms and severe thunderstorms.
- Flood watches and warnings.
- Snow, ice, and freezing rain.
- Other useful official advisories, watches, and warnings.

The service must distinguish:
1. Official government alerts, preserving the issuing authority and original classification.
2. Forecast-derived conditions, clearly labelled as predictions or threshold triggers.

## Notifications

Preferred first channel: Web Push, where supported.

Optional second channel: email, only if a genuinely free, sustainable provider and permitted use case are verified.

SMS is out of scope for the first release unless a legitimate zero-cost option is demonstrated.

Users select notification channels and weather preferences. They can unsubscribe and delete their stored information.

## User experience

A lightweight responsive website with:
- Landing page explaining the service.
- Location registration.
- Notification setup.
- Weather category and threshold settings.
- Dashboard showing active alerts and last successful update.
- Notification history.
- Account, privacy, and unsubscribe controls.

## Operating principles

- Backend performs scheduled weather monitoring.
- Phone does not continuously poll weather data.
- No unnecessary background processes, scripts, animations, or large dependencies.
- No advertisements or tracking scripts.
- No scraping, reverse-engineering private endpoints, or bypassing API restrictions.
- No secrets in public client code or the public repository.
- No paid subscriptions, paid APIs, paid hosting, automatic billing, or credit-card requirements.
- Verify all current pricing, free-tier quotas, licensing, attribution, redistribution, and public-service permissions before choosing a provider.
- A free personal-use license does not automatically permit a public service.
- The service supplements, not replaces, official emergency alert systems.

## Approval boundary

The project owner must explicitly approve:
- Final architecture and providers.
- External account creation or connection.
- Repository changes that affect an existing repository.
- Any billing or paid feature (normally prohibited).
- Public deployment.
- Live notification activation.
- Data collection beyond the minimum described here.

Claude may prepare proposed code and configurations for review, but must not perform these actions without approval.

## Definition of success

A user can register a location, choose weather conditions and notification channels, and receive a timely, understandable notification when an authorized data source reports a qualifying event. The system avoids repeated duplicate alerts, shows when data was last checked, protects subscriber information, and can be operated within verified free-service limits.
