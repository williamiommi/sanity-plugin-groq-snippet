import json5 from 'json5'
import {useCallback, useEffect, useMemo, useState} from 'react'
import {useProjectId} from 'sanity'
import {useRouter} from 'sanity/router'
import beautify from '../lib/beautify'
import {VISION_LOCAL_STORAGE_VARIABLE} from '../lib/constants'
import isValidJSON from '../lib/isValidJSON'
import GroqSnippet, {
  GROQ_SNIPPET_TYPE,
  GroqSnippetExport,
  GroqSnippetMutation,
} from '../types/GroqSnippet'
import GroqSnippetTag, {GroqSnippetTagReference} from '../types/GroqSnippetTag'
import {useGroqSnippetStore} from '../zustand/store'

interface useSnippetFormReturn {
  canConfirm: boolean
  title?: string
  description?: string
  query?: string
  queryParams?: string
  queryParamsError?: string | undefined
  formTags?: GroqSnippetTag[]
  snippetToExport: GroqSnippetExport | undefined
  setTitle: (title: string) => void
  setDescription: (description: string) => void
  setQuery: (query: string) => void
  beautifyQuery: () => void
  setFormTag: (query: string) => void
  setQueryParams: (queryParams: string) => void
  beautifyQueryParams: () => void
  saveSnippet: () => void
  loadSnippetOnVision: () => void
}

const useSnippetForm = (snippetToUpdate?: GroqSnippet): useSnippetFormReturn => {
  const projectId = useProjectId()
  const router = useRouter()
  const tags = useGroqSnippetStore((s) => s.tags)
  const addSnippet = useGroqSnippetStore((s) => s.addSnippet)
  const updateSnippet = useGroqSnippetStore((s) => s.updateSnippet)
  const visionTool = useGroqSnippetStore((s) => s.visionTool)
  const client = useGroqSnippetStore((s) => s.client)
  const [title, setTitle] = useState(snippetToUpdate?.title)
  const [description, setDescription] = useState(snippetToUpdate?.description)
  const [query, setQuery] = useState(snippetToUpdate?.query)
  const [queryParams, setQueryParams] = useState(snippetToUpdate?.queryParams)
  const [queryParamsError, setQueryParamsError] = useState<string | undefined>()
  const canConfirm = useMemo(
    () => !!title && !!query && !queryParamsError,
    [title, query, queryParamsError],
  )
  const [formTags, setFormTags] = useState<GroqSnippetTag[]>([])

  const snippetToExport = useMemo<GroqSnippetExport | undefined>(() => {
    if (!snippetToUpdate) return undefined
    return {
      _id: snippetToUpdate?._id,
      _type: snippetToUpdate?._type,
      title: title!,
      description: description!,
      tags: formTags.filter((tag) => tag.checked).map((tag) => tag.name.current),
      query: query!,
      queryParams,
    }
  }, [snippetToUpdate, title, description, formTags, query, queryParams])

  useEffect(() => {
    if (tags) {
      setFormTags(
        tags.map((t) => ({
          ...t,
          checked: !!snippetToUpdate?.tags?.find((nt) => nt._ref === t._id),
        })),
      )
    }
  }, [tags, snippetToUpdate?.tags])

  const setFormTag = (tagRef: string) => {
    setFormTags((state) => {
      if (!state) return []
      return state!.map((tag) => ({
        ...tag,
        checked: tag._id === tagRef ? !tag.checked : tag.checked,
      }))
    })
  }

  const saveSnippet = () => {
    if (title && query) {
      let tagsToSave: GroqSnippetTagReference[] = []
      if (formTags) {
        tagsToSave = formTags
          ?.filter((t) => t.checked)
          .map((t) => ({_type: 'reference', _ref: t._id}))
      }

      const snippetToStore: GroqSnippetMutation = {
        _type: GROQ_SNIPPET_TYPE,
        title,
        description,
        query,
        queryParams,
        tags: tagsToSave,
      }

      if (snippetToUpdate) {
        updateSnippet(snippetToUpdate._id, snippetToStore)
      } else {
        addSnippet(snippetToStore)
      }
    }
  }

  const handleQueryParams = (value: string) => {
    const isValid = isValidJSON(value)
    if (typeof isValid === 'boolean') {
      setQueryParams(value)
      setQueryParamsError(undefined)
    } else {
      setQueryParamsError(isValid)
    }
  }

  const beautifyQuery = useCallback(() => {
    if (query) setQuery(beautify(query))
  }, [query])

  const beautifyQueryParams = useCallback(() => {
    if (queryParams) setQueryParams(beautify(queryParams))
  }, [queryParams])

  const loadSnippetOnVision = useCallback(() => {
    if (!visionTool) return
    const localStorageVariable = `${VISION_LOCAL_STORAGE_VARIABLE}:${projectId}`
    const lastQueryString = localStorage.getItem(localStorageVariable)
    let newQueryObj = {query, params: queryParams}
    if (lastQueryString) {
      newQueryObj = JSON.parse(lastQueryString)
      newQueryObj.query = query
      newQueryObj.params = queryParams
    }
    localStorage.setItem(localStorageVariable, JSON.stringify(newQueryObj))
    // Vision 7 reads the key above only until it has stored state of its own, and opens the query
    // URL a `<tool>[url]` search param names. Vision 6 ignores the param.
    let search = ''
    if (client && query) {
      try {
        const url = new URL(client.getUrl(client.getDataUrl('query')))
        url.searchParams.set('query', query)
        const params: Record<string, unknown> = queryParams ? json5.parse(queryParams) : {}
        for (const [key, value] of Object.entries(params)) {
          url.searchParams.set(`$${key}`, JSON.stringify(value))
        }
        search = `?${new URLSearchParams([[`${visionTool.name}[url]`, url.toString()]])}`
      } catch {
        // Params that don't parse leave Vision on the stored query alone
      }
    }
    router.navigateUrl({path: `${visionTool.name}${search}`, replace: false})
  }, [client, projectId, router, visionTool, query, queryParams])

  return {
    title,
    description,
    formTags,
    canConfirm,
    query,
    queryParams,
    queryParamsError,
    snippetToExport,
    setQuery,
    beautifyQuery,
    setTitle,
    setDescription,
    setQueryParams: handleQueryParams,
    beautifyQueryParams,
    saveSnippet,
    setFormTag,
    loadSnippetOnVision,
  }
}

export default useSnippetForm
