# ADR-001: Data source responsibilities

**Date**: 2026-12-09
**Status**: Proposed

## Context

ha-vega-card is a lightweight bridge for embedding Vega-Lite visualizations in Home Assistant Lovelace dashboards.

The card retrieves data from Home Assistant and provides it as one or more named datasets to an embedded Vega visualization.

Home Assistant already provides mechanisms for preparing and transforming data, while Vega-Lite offers extensive capabilities for data processing and visualization.

To keep ha-vega-card lightweight, predictable, and maintainable, its data handling should be as transparent as possible.

However, data retrieved from Home Assistant is not always directly suitable for use as a Vega dataset. Some structural conversion is therefore necessary.

A clear separation of responsibilities is needed to avoid duplicating functionality and to guide future development.

## Options considered

1. Implement a comprehensive data transformation layer

Provide configurable transformations for filtering, aggregating, calculating, and restructuring data before passing it to Vega.

Advantages:

- Transformations can be tailored to Home Assistant data structures.
- Users can prepare data without relying on Vega transformations.

Disadvantages:

- Duplicates functionality already available in Vega.
- Increases implementation and maintenance complexity.
- Introduces another transformation language for users to learn.

2. Pass Home Assistant data directly to Vega without modification

Retrieve data and forward it without interpretation or transformation.

Advantages:

- Minimal implementation complexity.
- Maximum transparency.

Disadvantages:

- Some Home Assistant data structures are not directly usable as Vega datasets.
- Users would need to compensate for these differences in their Vega specifications.
- Different source types would require additional handling.

3. Separate data retrieval, structural conversion, and data transformation

Retrieve data from Home Assistant, perform only the structural conversions needed to expose it as Vega datasets, and delegate further transformations to Vega.

Advantages:

- Clear separation of responsibilities.
- Limited implementation complexity.
- Consistent handling of different Home Assistant data sources.
- Makes use of Vega's existing transformation capabilities.

Disadvantages:

- Requires a small set of card-specific structural transformations.
- Users must understand Vega transformations for more advanced data processing.

## Decision

Option 3 is adopted.

Data handling in ha-vega-card is divided into three responsibilities:

1. Data retrieval

The data source layer retrieves information from Home Assistant.

It supports different source types, including:

Current entity states.
Entity attributes.
Recorder history.

Source-specific interpretation is permitted where necessary.

For example, state and history sources are converted into timestamped records, with numeric strings converted to numbers where possible.

Attribute values are returned without modification because their structure cannot be assumed.

2. Structural conversion

The card provides a limited set of transformations to convert source data into structures suitable for Vega datasets.

For example, the entries transformation converts an object into an array of key-value records.

These transformations should be limited to structural adaptations required to bridge Home Assistant and Vega.

3. Data transformation and visualization

Filtering, aggregation, calculations, type conversions, and other content-related transformations are delegated to Vega whenever possible.

The card should not duplicate capabilities already provided by Vega without a compelling reason.

## Rationale

The primary purpose of ha-vega-card is to bridge Home Assistant and Vega-Lite, not to introduce another data processing framework.
Both systems already provide extensive data transformation capabilities:

- Home Assistant provides template sensors and other mechanisms for preparing, combining, and transforming data at the source.
- Vega-Lite provides transformations for filtering, calculating, aggregating, and otherwise processing data within the visualization.

Duplicating these capabilities would increase implementation complexity, introduce additional configuration concepts, and create unnecessary maintenance responsibilities.

However, some lightweight structural transformations can significantly improve usability by bridging differences between Home Assistant data structures and Vega datasets.
Such transformations are justified when they provide clear practical benefits without introducing substantial complexity.

The guiding principle is therefore:

> Provide simple structural adaptations where they improve usability, but leave general-purpose data transformations to Home Assistant and Vega.

This keeps the card lightweight while avoiding unnecessary complexity in common configurations.

## Consequences

- Data retrieval and structural conversion remain separate components.
- Source-specific interpretation is permitted where required for consistent data representation.
- Attribute values are preserved unless an explicit transformation is configured.
- Card-specific transformations should remain limited in scope.
- New transformations should only be introduced when Vega cannot reasonably perform the required operation.
- The card does not guarantee that arbitrary Home Assistant data is directly suitable for visualization without configuration.
- Future support for additional data types or structural transformations must respect this separation of responsibilities.
