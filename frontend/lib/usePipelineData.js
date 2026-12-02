"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

// Loads pipelines and the deals of the selected pipeline. Used by two pages.
export default function usePipelineData() {
  const [pipelines, setPipelines] = useState([]);
  const [pipelineId, setPipelineId] = useState("");
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPipelines = useCallback(async (selectId) => {
    try {
      const data = await apiFetch("/pipelines/");
      setPipelines(data.results);
      setPipelineId((current) => selectId || current || data.results[0]?.id || "");
    } catch (err) {
      setError(err.message || "Could not load pipelines.");
      setLoading(false);
    }
  }, []);

  const loadDeals = useCallback(async () => {
    if (!pipelineId) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch(`/deals/?pipeline=${pipelineId}`);
      setDeals(data.results);
    } catch (err) {
      setError(err.message || "Could not load deals.");
    } finally {
      setLoading(false);
    }
  }, [pipelineId]);

  useEffect(() => {
    loadPipelines();
  }, [loadPipelines]);

  useEffect(() => {
    loadDeals();
  }, [loadDeals]);

  const pipeline = pipelines.find((p) => p.id === pipelineId) || null;

  return {
    pipelines,
    pipeline,
    pipelineId,
    setPipelineId,
    deals,
    setDeals,
    loading,
    error,
    setError,
    reload: loadDeals,
    loadPipelines,
  };
}