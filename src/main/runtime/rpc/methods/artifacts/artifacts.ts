import { requirePublicCloud } from '../../../../../shared/product/product-config'
import { defineMethod } from '../../core'
import {
  ArtifactsDeleteParams,
  ListOptions,
  SourceRequest,
  WriteRequest
} from '../../../../../shared/rpc-contract/artifacts/artifacts-params'

export const ARTIFACT_METHODS = [
  defineMethod({
    name: 'artifacts.list',
    permission: 'workspace',
    params: ListOptions,
    handler: (params, { runtime }) => runtime.listArtifacts(params)
  }),
  defineMethod({
    name: 'artifacts.getPublishedLink',
    permission: 'workspace',
    params: SourceRequest,
    handler: (params, { runtime }) => {
      requirePublicCloud()
      return runtime.getPublishedArtifactLink(params)
    }
  }),
  defineMethod({
    name: 'artifacts.share',
    permission: 'workspace',
    params: WriteRequest,
    handler: (params, { runtime }) => {
      requirePublicCloud()
      return runtime.shareArtifact(params)
    }
  }),
  defineMethod({
    name: 'artifacts.publish',
    permission: 'workspace',
    params: WriteRequest,
    handler: (params, { runtime }) => {
      requirePublicCloud()
      return runtime.publishArtifact(params)
    }
  }),
  defineMethod({
    name: 'artifacts.update',
    permission: 'workspace',
    params: WriteRequest,
    handler: (params, { runtime }) => {
      requirePublicCloud()
      return runtime.updateArtifact(params)
    }
  }),
  defineMethod({
    name: 'artifacts.unshare',
    permission: 'workspace',
    params: SourceRequest,
    handler: (params, { runtime }) => {
      requirePublicCloud()
      return runtime.unshareArtifact(params)
    }
  }),
  defineMethod({
    name: 'artifacts.delete',
    permission: 'workspace',
    params: ArtifactsDeleteParams,
    handler: (params, { runtime }) => runtime.deleteArtifact(params.id, params)
  })
]
