# es6pledges

## TL;DR

* Pledge adds consent-based release to Promise-compatible work.
* A release request may clean up and settle work, or be refused by its policy.
* Release is scoped to the pledge receiving the request; release a source pledge to affect its downstream chain.
* Aggregates own releasable members by default. Use `Pledge.borrowed( pledge )` to keep a shared member under caller control.
* The package has no runtime dependencies.

## Purpose

Promises describe when asynchronous work settles, but they do not provide a standard way for callers to ask that work to stop. Pledge gives resource-owning work a release path that can clean up before reporting an early result.

## Solution

`@debonet/es6pledges` exports `Pledge`, a Promise-compatible class, and `fclassReleasable`, a factory for adding the release contract to another Promise-compatible class. The API includes release-direction wrappers, an AbortSignal adapter, detached promises, and release-aware combinators.

## Method

An executor returns the policy that handles a later release request. A policy can consent after cleanup or refuse; only consent allows release to settle the pledge. Releasing a derived pledge affects that pledge and any in-flight child it owns, while releasing the source lets ordinary Promise settlement flow downstream.

See [the Pledge contract](specs/pledge.md), [chain and combinator behavior](specs/chains-combinators.md), and [the build and validation commands](specs/build.md).
